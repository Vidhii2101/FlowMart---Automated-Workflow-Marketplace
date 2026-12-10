import api from "./api";

const FINISHED = ["completed", "failed"];
const RECONNECT_DELAYS = [1000, 2000, 5000, 10000]; // then stays at 10s
const FALLBACK_POLL_MS = 15000;
const CLOSE_UNAUTHORIZED = 4401;
const CLOSE_NOT_FOUND = 4404;

function socketUrl(executionId) {
  const base = new URL(api.defaults.baseURL || window.location.origin, window.location.origin);
  base.protocol = base.protocol === "https:" ? "wss:" : "ws:";
  base.pathname = `${base.pathname.replace(/\/$/, "")}/executions/${encodeURIComponent(executionId)}/ws`;
  return base.toString();
}

function accessToken() {
  return localStorage.getItem("access_token") || sessionStorage.getItem("access_token") || "";
}

/** Merge a step event into a list, keeping order; steps are keyed by id. */
function mergeStep(steps, step) {
  const list = steps || [];
  const i = list.findIndex((s) => s.id === step.id);
  if (i === -1) return [...list, step];
  const next = [...list];
  next[i] = { ...list[i], ...step };
  return next;
}

/**
 * Follow one run live over a WebSocket.
 *
 * onUpdate(run) is called with the full run (including run.steps) whenever
 * anything changes; onDone(run) once when it finishes. If the socket drops it
 * reconnects with backoff and re-reads the run once, and while disconnected it
 * falls back to a slow HTTP check, so a missed "finished" is never lost.
 * Returns a function that stops watching.
 */
export function watchRun(executionId, { onUpdate, onDone }) {
  let run = null;
  let socket = null;
  let stopped = false;
  let attempts = 0;
  let reconnectTimer = null;
  let fallbackTimer = null;

  const emit = (next) => {
    run = next;
    onUpdate?.(run);
    if (FINISHED.includes(run.status)) finish();
  };

  const finish = () => {
    if (stopped) return;
    stop();
    onDone?.(run);
  };

  const refetch = async () => {
    try {
      const { data } = await api.get(`/executions/${executionId}`);
      if (!stopped) emit({ ...data, steps: data.steps?.length ? data.steps : run?.steps || [] });
    } catch {
      /* the socket or the next check will catch up */
    }
  };

  const startFallback = () => {
    if (fallbackTimer || stopped) return;
    fallbackTimer = setInterval(refetch, FALLBACK_POLL_MS);
  };

  const stopFallback = () => {
    clearInterval(fallbackTimer);
    fallbackTimer = null;
  };

  const scheduleReconnect = () => {
    if (stopped) return;
    const delay = RECONNECT_DELAYS[Math.min(attempts, RECONNECT_DELAYS.length - 1)];
    attempts += 1;
    if (attempts >= 2) startFallback();
    reconnectTimer = setTimeout(connect, delay);
  };

  const onMessage = (message) => {
    let event;
    try { event = JSON.parse(message.data); } catch { return; }
    switch (event.type) {
      case "snapshot":
        attempts = 0;
        stopFallback();
        emit(event.run);
        break;
      case "status":
        // Status events carry the run without live steps; keep the ones we have
        // unless the finished run brings its saved list.
        emit({ ...run, ...event.run, steps: event.run.steps?.length ? event.run.steps : run?.steps || [] });
        break;
      case "step":
        emit({ ...run, steps: mergeStep(run?.steps, event.step) });
        break;
      case "resync":
        refetch();
        break;
      default:
        break; // ping
    }
  };

  function connect() {
    if (stopped) return;
    try {
      socket = new WebSocket(socketUrl(executionId));
    } catch {
      scheduleReconnect();
      return;
    }
    socket.onopen = () => socket.send(JSON.stringify({ type: "auth", token: accessToken() }));
    socket.onmessage = onMessage;
    socket.onclose = (e) => {
      socket = null;
      if (stopped) return;
      if (e.code === CLOSE_UNAUTHORIZED || e.code === CLOSE_NOT_FOUND) {
        // Can't watch live (signed out or not ours): settle with one read.
        refetch().finally(stop);
        return;
      }
      // Closed by the server after the last message, or dropped: re-read
      // the run, and reconnect only if it is still going.
      refetch().then(() => { if (!stopped) scheduleReconnect(); });
    };
  }

  function stop() {
    stopped = true;
    clearTimeout(reconnectTimer);
    stopFallback();
    if (socket && socket.readyState <= WebSocket.OPEN) socket.close();
    socket = null;
  }

  connect();
  return stop;
}
