import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, CheckCircle2, Coins, Link2, ListChecks, Loader2, Play, Save } from "lucide-react";
import api from "../Services/api";
import BuyerPageLayout, { Panel } from "../Components/BuyerPageLayout";
import { RunBadge } from "./MyWorkflows";

const INPUT_TYPES = { email: "email", number: "number", url: "url", date: "date" };

function errorText(err, fallback) {
  const detail = err.response?.data?.detail;
  if (Array.isArray(detail)) return detail.map((d) => d.msg).join(", ");
  if (detail && typeof detail === "object") return detail.message || detail.code || fallback;
  return detail || fallback;
}

function selectionsFrom(tools) {
  const picks = {};
  (tools || []).forEach((tool) => { if (tool.connection_id) picks[tool.toolkit] = tool.connection_id; });
  return picks;
}

export default function RunWorkflow() {
  const { id } = useParams();
  const [state, setState] = useState(null);
  const [values, setValues] = useState({});
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [connecting, setConnecting] = useState("");
  const [error, setError] = useState("");
  const [run, setRun] = useState(null);
  const pollRef = useRef(null);

  const applyState = useCallback((data) => {
    setState(data);
    setValues(data.field_values || {});
    setDirty(false);
  }, []);

  const reload = useCallback(async () => {
    const { data } = await api.get(`/my/workflows/${id}`);
    applyState(data);
    return data;
  }, [id, applyState]);

  const pollRun = useCallback((executionId) => {
    clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      try {
        const { data } = await api.get(`/executions/${executionId}`);
        setRun(data);
        if (data.status === "completed" || data.status === "failed") {
          clearInterval(pollRef.current);
          reload().catch(() => {});
        }
      } catch {
        clearInterval(pollRef.current);
      }
    }, 2500);
  }, [reload]);

  useEffect(() => {
    api.get(`/my/workflows/${id}`)
      .then(({ data }) => {
        applyState(data);
        const latest = data.active_run || data.runs?.[0] || null;
        setRun(latest);
        if (data.active_run) pollRun(data.active_run.id);
      })
      .catch((err) => setError(errorText(err, "Unable to load this workflow.")))
      .finally(() => setLoading(false));
    return () => clearInterval(pollRef.current);
  }, [id, applyState, pollRun]);

  const saveSetup = async (connectionIds) => {
    const body = { field_values: values };
    if (connectionIds) body.connection_ids = connectionIds;
    const { data } = await api.put(`/my/workflows/${id}/setup`, body);
    applyState(data);
    return data;
  };

  const save = async () => {
    setBusy("save");
    setError("");
    try { await saveSetup(); } catch (err) { setError(errorText(err, "Could not save your details.")); }
    setBusy("");
  };

  const pickAccount = async (toolkit, connectionId) => {
    const picks = { ...selectionsFrom(state.tools), [toolkit]: Number(connectionId) };
    setBusy("save");
    setError("");
    try { await saveSetup(Object.values(picks)); } catch (err) { setError(errorText(err, "Could not select that account.")); }
    setBusy("");
  };

  const connectApp = async (toolkit) => {
    setConnecting(toolkit);
    setError("");
    const popup = window.open("", "flowmart_connect", "width=600,height=720");
    try {
      const { data } = await api.post("/connections/connect", { toolkit });
      if (popup) popup.location.href = data.redirect_url;
      else window.open(data.redirect_url, "_blank");
      let polls = 0;
      const timer = setInterval(async () => {
        try {
          const res = await api.post(`/connections/${data.connection_id}/finalize`);
          if (res.data.status === "active") {
            clearInterval(timer);
            const picks = { ...selectionsFrom(state.tools), [toolkit]: data.connection_id };
            await saveSetup(Object.values(picks));
            setConnecting("");
          } else if (++polls >= 60) {
            clearInterval(timer);
            setConnecting("");
            setError(`Connecting ${toolkit} timed out. Try again.`);
          }
        } catch (err) {
          clearInterval(timer);
          setConnecting("");
          setError(errorText(err, "Could not verify the connection."));
        }
      }, 3000);
    } catch (err) {
      if (popup) popup.close();
      setConnecting("");
      setError(errorText(err, "Could not start the connection."));
    }
  };

  const runNow = async () => {
    setBusy("run");
    setError("");
    try {
      if (dirty) {
        const fresh = await saveSetup();
        if (fresh.installation_status !== "ready") {
          setError("Fill in all required details and connect every app before running.");
          setBusy("");
          return;
        }
      }
      const { data } = await api.post(`/my/workflows/${id}/run`);
      setRun({ id: data.execution_id, status: "queued" });
      pollRun(data.execution_id);
      reload().catch(() => {});
    } catch (err) {
      const detail = err.response?.data?.detail;
      if (detail?.code === "already_running" && detail.execution_id) pollRun(detail.execution_id);
      if (detail?.code === "reconnect_required") reload().catch(() => {});
      if (detail?.code === "insufficient_credits") reload().catch(() => {});
      setError(errorText(err, "Could not start the run."));
    }
    setBusy("");
  };

  if (loading) return <BuyerPageLayout title="Loading..." description=""><Panel className="mt-8 text-center text-slate-500">Loading workflow...</Panel></BuyerPageLayout>;
  if (!state) {
    return (
      <BuyerPageLayout title="Workflow not found" description="">
        <Panel className="mt-8 text-center text-red-600">{error || "Workflow not found."}</Panel>
        <Link to="/my-workflows" className="mt-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-flowlime"><ArrowLeft size={16} /> Back to My Workflows</Link>
      </BuyerPageLayout>
    );
  }

  const running = run && (run.status === "queued" || run.status === "running");
  const credits = state.credits;
  const creditsOk = !credits || credits.can_run;
  const missingKeys = new Set(state.missing_fields.map((m) => m.key));
  const appsReady = state.tools.every((tool) => tool.state === "connected");
  const field = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-flowlime";

  return (
    <BuyerPageLayout title={state.name} description={state.description}>
      <Link to="/my-workflows" className="mt-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-flowlime"><ArrowLeft size={16} /> Back to My Workflows</Link>

      {error && <div className="mt-6 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
      {!state.available && (
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          This workflow is temporarily unavailable while it is being updated. You can still prepare your setup and run it once it is back.
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          {/* Step 1: apps */}
          <Panel>
            <div className="flex items-center gap-2"><Link2 size={18} className="text-flowlime" /><h2 className="text-lg font-bold">1. Connect your apps</h2></div>
            <p className="mt-1 text-sm text-slate-500">The workflow acts on your own accounts. Each app opens a secure sign-in window.</p>
            {!state.tools.length && <p className="mt-4 text-sm text-slate-500">This workflow does not need any apps.</p>}
            <div className="mt-4 space-y-3">
              {state.tools.map((tool) => (
                <div key={tool.toolkit} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {tool.logo_url && <img src={tool.logo_url} alt="" className="h-8 w-8 rounded" />}
                      <div className="min-w-0">
                        <p className="font-semibold">{tool.name}</p>
                        {tool.reason && <p className="truncate text-xs text-slate-500">{tool.reason}</p>}
                      </div>
                    </div>
                    {tool.state === "connected"
                      ? <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-green-600"><CheckCircle2 size={15} /> Connected</span>
                      : <button onClick={() => connectApp(tool.toolkit)} disabled={!!connecting} className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-flowlime px-3 py-2 text-xs font-bold text-black disabled:opacity-50">
                          {connecting === tool.toolkit ? <><Loader2 size={14} className="animate-spin" /> Waiting for sign-in...</> : "Connect"}
                        </button>}
                  </div>
                  {tool.accounts.length > 0 && (
                    <div className="mt-3 flex items-center gap-2">
                      <select value={tool.connection_id || ""} onChange={(e) => e.target.value && pickAccount(tool.toolkit, e.target.value)} disabled={!!busy} className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                        <option value="">Choose an account...</option>
                        {tool.accounts.map((account) => <option key={account.connection_id} value={account.connection_id}>{account.label}</option>)}
                      </select>
                      {tool.state === "connected" && <button onClick={() => connectApp(tool.toolkit)} disabled={!!connecting} className="text-xs text-slate-500 hover:text-flowlime">+ Another</button>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Panel>

          {/* Step 2: inputs */}
          <Panel>
            <div className="flex items-center gap-2"><ListChecks size={18} className="text-flowlime" /><h2 className="text-lg font-bold">2. Fill in your details</h2></div>
            {!state.fields.length && <p className="mt-4 text-sm text-slate-500">No details needed. This workflow is ready once your apps are connected.</p>}
            <div className="mt-4 space-y-4">
              {state.fields.map((f) => (
                <label key={f.key} className="block text-sm font-medium text-slate-700">
                  {f.label}{f.required && <span className="text-red-500"> *</span>}
                  {f.type === "text"
                    ? <textarea rows={3} value={values[f.key] || ""} onChange={(e) => { setValues({ ...values, [f.key]: e.target.value }); setDirty(true); }} className={field} />
                    : <input type={INPUT_TYPES[f.type] || "text"} value={values[f.key] || ""} onChange={(e) => { setValues({ ...values, [f.key]: e.target.value }); setDirty(true); }} className={field} />}
                  {f.description && <span className="mt-1 block text-xs font-normal text-slate-500">{f.description}</span>}
                  {missingKeys.has(f.key) && !dirty && <span className="mt-1 block text-xs font-normal text-amber-600">Required</span>}
                </label>
              ))}
            </div>
            {!!state.fields.length && (
              <button onClick={save} disabled={!!busy || !dirty} className="mt-5 inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-40">
                {busy === "save" ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Save details
              </button>
            )}
          </Panel>
        </div>

        {/* Step 3: run */}
        <div className="space-y-6">
          <Panel>
            <div className="flex items-center gap-2"><Play size={18} className="text-flowlime" /><h2 className="text-lg font-bold">3. Run the workflow</h2></div>
            <ul className="mt-4 space-y-2 text-sm">
              <li className={appsReady ? "text-green-600" : "text-slate-500"}>{appsReady ? "✓" : "○"} Apps connected</li>
              <li className={!state.missing_fields.length && !dirty ? "text-green-600" : "text-slate-500"}>{!state.missing_fields.length && !dirty ? "✓" : "○"} Details filled in{dirty ? " (unsaved changes)" : ""}</li>
              {credits && <li className={creditsOk ? "text-green-600" : "text-amber-700"}>{creditsOk ? "✓" : "○"} At least {credits.min_balance_to_run} credits in your wallet (you have {credits.balance})</li>}
            </ul>
            {credits && (
              <div className={`mt-4 flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm ${creditsOk ? "border-slate-200 bg-slate-50 text-slate-600" : "border-amber-300 bg-amber-50 text-amber-800"}`}>
                <span className="flex items-center gap-2"><Coins size={16} />{creditsOk ? `Each run uses ${credits.run_cost} credits.` : `You need at least ${credits.min_balance_to_run} credits to run.`}</span>
                <Link to="/wallet" className="shrink-0 font-semibold text-flowlime hover:underline">{creditsOk ? "Wallet" : "Top up"}</Link>
              </div>
            )}
            <button
              onClick={runNow}
              disabled={!!busy || running || !state.available || !appsReady || !creditsOk || (!dirty && !state.can_run)}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-flowlime px-5 py-3 text-sm font-bold text-black disabled:opacity-40"
            >
              {running || busy === "run" ? <><Loader2 size={16} className="animate-spin" /> Running...</> : <><Play size={16} /> Run now</>}
            </button>

            {run && (
              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between"><p className="text-sm font-semibold">Latest run</p><RunBadge run={run} /></div>
                {running && <p className="mt-2 text-sm text-slate-500">The workflow is working through its steps. This can take a minute or two.</p>}
                {run.message && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{run.message}</p>}
                {run.error && <p className="mt-2 whitespace-pre-wrap text-sm text-red-600">{run.error}</p>}
                {run.completed_at && <p className="mt-2 text-xs text-slate-400">Finished {new Date(run.completed_at).toLocaleString()}</p>}
              </div>
            )}
          </Panel>

          {state.runs.length > 0 && (
            <Panel>
              <h2 className="text-lg font-bold">Run history</h2>
              <ul className="mt-3 divide-y divide-slate-200">
                {state.runs.map((r) => (
                  <li key={r.id}>
                    <button onClick={() => setRun(r)} className="flex w-full items-center justify-between py-2.5 text-left text-sm hover:text-flowlime">
                      <span className="text-slate-600">{new Date(r.queued_at).toLocaleString()}</span>
                      <RunBadge run={r} />
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </BuyerPageLayout>
  );
}
