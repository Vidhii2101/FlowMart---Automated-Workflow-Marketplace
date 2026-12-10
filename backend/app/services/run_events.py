"""Live run updates for WebSocket clients.

The run worker publishes events here as a run moves along (status changes and
each agent step); every WebSocket watching that run gets them immediately.
Steps of runs in progress are kept in memory so a client that connects late
still sees them; when a run ends its steps are saved on the execution row.

In-process only, like the run worker itself: correct with a single API
process. Running several processes needs a shared bus (e.g. Redis pub/sub).
All methods must be called on the API's event loop (use publish_threadsafe
from other threads).
"""

import asyncio
import json
import logging
from datetime import datetime, timezone

from .toolkits import SUPPORTED_TOOLKITS

log = logging.getLogger("flowmart.run_events")

MAX_STEPS = 60
QUEUE_SIZE = 200


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class RunEventHub:
    def __init__(self) -> None:
        self._subscribers: dict[str, set[asyncio.Queue]] = {}
        self._steps: dict[str, list[dict]] = {}
        self._loop: asyncio.AbstractEventLoop | None = None

    def bind_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop

    # --- subscribers -------------------------------------------------------

    def subscribe(self, execution_id: str) -> asyncio.Queue:
        queue: asyncio.Queue = asyncio.Queue(maxsize=QUEUE_SIZE)
        self._subscribers.setdefault(execution_id, set()).add(queue)
        return queue

    def unsubscribe(self, execution_id: str, queue: asyncio.Queue) -> None:
        subs = self._subscribers.get(execution_id)
        if subs:
            subs.discard(queue)
            if not subs:
                self._subscribers.pop(execution_id, None)

    def subscriber_count(self, execution_id: str) -> int:
        return len(self._subscribers.get(execution_id, ()))

    # --- publishing --------------------------------------------------------

    def publish(self, execution_id: str, event: dict) -> None:
        if event.get("type") == "step":
            self._record_step(execution_id, event["step"])
        for queue in list(self._subscribers.get(execution_id, ())):
            try:
                queue.put_nowait(event)
            except asyncio.QueueFull:
                # A client that fell far behind: drop what it missed and tell
                # it to reload the full state instead of growing memory.
                log.warning("Run-event subscriber for %s fell behind; asking it to resync", execution_id)
                while not queue.empty():
                    queue.get_nowait()
                queue.put_nowait({"type": "resync"})

    def publish_threadsafe(self, execution_id: str, event: dict) -> None:
        """For the agent thread: hand the event to the API's event loop."""
        if self._loop is None or self._loop.is_closed():
            return
        self._loop.call_soon_threadsafe(self.publish, execution_id, event)

    def _record_step(self, execution_id: str, step: dict) -> None:
        steps = self._steps.setdefault(execution_id, [])
        for i, existing in enumerate(steps):
            if existing["id"] == step["id"]:
                steps[i] = {**existing, **step}
                return
        if len(steps) < MAX_STEPS:
            steps.append(step)

    def steps(self, execution_id: str) -> list[dict]:
        return list(self._steps.get(execution_id, []))

    def finish(self, execution_id: str) -> list[dict]:
        """Run ended: return its steps (to be saved) and forget them here."""
        steps = self._steps.pop(execution_id, [])
        for step in steps:  # anything still "running" never got a result
            if step.get("status") == "running":
                step["status"] = "stopped"
                step["finished_at"] = _now_iso()
        return steps


hub = RunEventHub()


# --- Step labels --------------------------------------------------------------

META_TOOL_LABELS = {
    "COMPOSIO_SEARCH_TOOLS": "Finding the right app actions",
    "COMPOSIO_GET_TOOL_SCHEMAS": "Preparing the app actions",
    "COMPOSIO_MANAGE_CONNECTIONS": "Checking app connections",
    "COMPOSIO_REMOTE_WORKBENCH": "Processing data",
    "COMPOSIO_REMOTE_BASH_TOOL": "Processing data",
    "COMPOSIO_WAIT_FOR_CONNECTIONS": "Waiting for app connections",
}
EXECUTE_TOOL = "COMPOSIO_MULTI_EXECUTE_TOOL"


def _app_action(slug: str) -> tuple[str | None, str]:
    """GOOGLEDRIVE_UPLOAD_FILE -> ("Google Drive", "upload file")."""
    lower = slug.lower()
    for key in sorted(SUPPORTED_TOOLKITS, key=len, reverse=True):
        if lower.startswith(key + "_"):
            return SUPPORTED_TOOLKITS[key], lower[len(key) + 1:].replace("_", " ")
    return None, lower.replace("_", " ")


def _humanize(slug: str) -> str:
    app, action = _app_action(slug)
    return f"{app}: {action}" if app else action.capitalize()


def describe_tool_call(name: str, arguments) -> tuple[str, list[str]]:
    """A short, user-facing label for one tool call, and the apps it touches.
    Never includes argument values (they can hold the user's data)."""
    if name == EXECUTE_TOOL:
        try:
            args = json.loads(arguments) if isinstance(arguments, str) else (arguments or {})
        except ValueError:
            args = {}
        slugs = [t.get("tool_slug") for t in (args.get("tools") or []) if isinstance(t, dict) and t.get("tool_slug")]
        if slugs:
            labels = [_humanize(s) for s in slugs]
            apps = sorted({a for a, _ in map(_app_action, slugs) if a})
            label = labels[0] if len(labels) == 1 else f"{labels[0]} (+{len(labels) - 1} more)"
            return label[:120], apps
        return "Running app actions", []
    if name in META_TOOL_LABELS:
        return META_TOOL_LABELS[name], []
    return _humanize(name)[:120], []


def output_failed(output) -> bool:
    """Best effort: did a tool report failure in its output?"""
    try:
        data = json.loads(output) if isinstance(output, str) else output
    except ValueError:
        return False
    if not isinstance(data, dict):
        return False
    if data.get("successful") is False or data.get("success") is False:
        return True
    results = (data.get("data") or {}).get("results") if isinstance(data.get("data"), dict) else None
    if isinstance(results, list) and results and all(isinstance(r, dict) and r.get("error") for r in results):
        return True
    return bool(data.get("error")) and not data.get("data")


def step_started(step_id: str, name: str, arguments) -> dict:
    label, apps = describe_tool_call(name, arguments)
    return {"type": "step", "step": {"id": step_id, "label": label, "apps": apps, "status": "running",
                                     "started_at": _now_iso(), "finished_at": None}}


def step_finished(step_id: str, output) -> dict:
    return {"type": "step", "step": {"id": step_id, "status": "failed" if output_failed(output) else "done",
                                     "finished_at": _now_iso()}}
