import { useEffect, useState } from "react";
import { CheckCircle2, CircleSlash, Loader2, XCircle } from "lucide-react";

function seconds(step, now) {
  if (!step.started_at) return null;
  const end = step.finished_at ? new Date(step.finished_at).getTime() : now;
  const s = Math.max(0, Math.round((end - new Date(step.started_at).getTime()) / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

const ICONS = {
  running: <Loader2 size={16} className="animate-spin text-flowlime" />,
  done: <CheckCircle2 size={16} className="text-green-600" />,
  failed: <XCircle size={16} className="text-red-600" />,
  stopped: <CircleSlash size={16} className="text-slate-400" />,
};

/** The agent's steps for one run, updating live while it runs. */
export default function RunSteps({ run }) {
  const steps = run?.steps || [];
  const live = run && (run.status === "queued" || run.status === "running");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!live) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [live]);

  if (!steps.length) {
    if (!live) return null;
    return (
      <p className="mt-3 flex items-center gap-2 text-sm text-slate-500">
        <Loader2 size={15} className="animate-spin text-flowlime" />
        {run.status === "queued" ? "Waiting to start..." : "Reading the instructions..."}
      </p>
    );
  }

  return (
    <ol className="mt-3 space-y-2" aria-live="polite">
      {steps.map((step, i) => (
        <li key={step.id} className="flex items-start gap-2.5 text-sm">
          <span className="mt-0.5 shrink-0">{ICONS[step.status] || ICONS.done}</span>
          <span className="min-w-0 flex-1">
            <span className={step.status === "running" ? "font-medium text-slate-900" : step.status === "failed" ? "text-red-700" : "text-slate-700"}>
              {i + 1}. {step.label}
            </span>
          </span>
          <span className="shrink-0 text-xs tabular-nums text-slate-400">{seconds(step, now)}</span>
        </li>
      ))}
      {live && steps.every((s) => s.status !== "running") && (
        <li className="flex items-center gap-2.5 text-sm text-slate-500">
          <Loader2 size={16} className="animate-spin text-flowlime" /> Deciding the next step...
        </li>
      )}
    </ol>
  );
}
