import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  FileText,
  Link2,
  ListChecks,
  Loader2,
  Play,
  Plus,
  Rocket,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";

import Navbar from "../Components/Navbar";
import Footer from "../Components/Footer";
import api from "../Services/api";
import RunSteps from "../Components/RunSteps";
import { watchRun } from "../Services/runSocket";

const FIELD_TYPES = ["string", "email", "number", "url", "text", "date"];
const STATUS_LABELS = {
  analyzing: "Analyzing prompt",
  needs_setup: "Needs setup",
  runbook_ready: "Runbook ready, test it",
  tested: "Tested",
};

function errorText(err, fallback) {
  const detail = err.response?.data?.detail;
  if (Array.isArray(detail)) return detail.map((d) => d.msg).join(", ");
  if (detail && typeof detail === "object") return detail.message || detail.code || fallback;
  return detail || fallback;
}

function Card({ step, icon: Icon, title, subtitle, children }) {
  return (
    <section className="bg-flowdark-card border border-flowdark-border rounded-2xl p-6 mb-6">
      <div className="flex items-start gap-3 mb-5">
        <div className="w-9 h-9 rounded-xl bg-flowdark-surface border border-flowdark-border flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4 text-flowlime" />
        </div>
        <div>
          <p className="text-xs uppercase tracking-widest text-flowdark-textSecondary">Step {step}</p>
          <h2 className="text-lg font-semibold text-white">{title}</h2>
          {subtitle && <p className="text-sm text-flowdark-textSecondary mt-1">{subtitle}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

export default function WorkflowSetup() {
  const { id } = useParams();
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const [prompt, setPrompt] = useState("");
  const [schema, setSchema] = useState([]);
  const [adminValues, setAdminValues] = useState({});
  const [testValues, setTestValues] = useState({});
  const [selected, setSelected] = useState({});
  const [connecting, setConnecting] = useState("");
  const [run, setRun] = useState(null);
  const autoAnalyzed = useRef(false);
  const pollRef = useRef(null);

  const applyState = useCallback((data) => {
    setState(data);
    setPrompt(data.prompt || "");
    setSchema(data.field_schema || []);
    setAdminValues(data.admin_field_values || {});
    setTestValues(data.test_field_values || {});
    const picks = {};
    (data.tools || []).forEach((t) => {
      if (t.connection_id) picks[t.toolkit] = t.connection_id;
    });
    setSelected(picks);
    if (data.last_test_run) setRun(data.last_test_run);
  }, []);

  const call = useCallback(
    async (label, request) => {
      setBusy(label);
      setError("");
      try {
        const response = await request();
        if (response?.data?.workflow_id) applyState(response.data);
        return response;
      } catch (err) {
        setError(errorText(err, "Something went wrong."));
        return null;
      } finally {
        setBusy("");
      }
    },
    [applyState]
  );

  const load = useCallback(async () => {
    try {
      const response = await api.get(`/admin/workflows/${id}/automation`);
      applyState(response.data);
      return response.data;
    } catch (err) {
      setError(errorText(err, "Unable to load workflow."));
      return null;
    } finally {
      setLoading(false);
    }
  }, [id, applyState]);

  // Live updates over a WebSocket (status and each step), not polling.
  // When the run ends, reload to get the full result with the tool log.
  const followRun = useCallback((executionId) => {
    pollRef.current?.();
    pollRef.current = watchRun(executionId, { onUpdate: setRun, onDone: () => load() });
  }, [load]);

  const analyze = useCallback(
    () => call("analyze", () => api.post(`/admin/workflows/${id}/automation/analyze`, { prompt })),
    [call, id, prompt]
  );

  // Load, and start the process straight away for a freshly created workflow.
  useEffect(() => {
    api
      .get(`/admin/workflows/${id}/automation`)
      .then((response) => {
        applyState(response.data);
        setLoading(false);
        const data = response.data;
        if (data.last_test_run && ["queued", "running"].includes(data.last_test_run.status)) {
          followRun(data.last_test_run.id);
        }
        if (data.prompt && !data.automation_status && !autoAnalyzed.current) {
          autoAnalyzed.current = true;
          call("analyze", () => api.post(`/admin/workflows/${id}/automation/analyze`, {}));
        }
      })
      .catch((err) => {
        setError(errorText(err, "Unable to load workflow."));
        setLoading(false);
      });
    return () => pollRef.current?.();
  }, [id, applyState, call, followRun]);

  const saveSetup = (regenerate = false) =>
    call("save", () =>
      api.put(`/admin/workflows/${id}/automation/setup`, {
        field_schema: schema,
        admin_field_values: adminValues,
        test_field_values: testValues,
        connection_ids: Object.values(selected).filter(Boolean).map(Number),
        regenerate,
      })
    );

  const updateField = (index, patch) => setSchema((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const removeField = (index) => setSchema((rows) => rows.filter((_, i) => i !== index));
  const addField = () =>
    setSchema((rows) => [
      ...rows,
      { key: `field_${rows.length + 1}`, label: "New input", type: "string", required: true, scope: "buyer", description: "" },
    ]);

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
            setConnecting("");
            const fresh = await load();
            if (fresh) setSelected((prev) => ({ ...prev, [toolkit]: data.connection_id }));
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

  const testRun = async () => {
    const response = await call("test", () => api.post(`/admin/workflows/${id}/automation/test-run`));
    if (response) {
      setRun({ id: response.data.execution_id, status: "queued" });
      followRun(response.data.execution_id);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-flowdark text-flowdark-text">
        <Navbar />
        <p className="p-10 text-center text-flowdark-textSecondary">Loading workflow...</p>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="min-h-screen bg-flowdark text-flowdark-text">
        <Navbar />
        <p className="p-10 text-center text-red-400">{error || "Workflow not found."}</p>
      </div>
    );
  }

  const published = state.status === "published";
  const analyzed = state.automation_status && state.automation_status !== "analyzing";
  const running = run && (run.status === "queued" || run.status === "running");
  const input = "w-full bg-black border border-flowdark-border rounded-lg p-2 text-sm text-white disabled:opacity-60";

  return (
    <div className="min-h-screen bg-flowdark text-flowdark-text">
      <Navbar />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Link to="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-flowdark-textSecondary hover:text-flowlime mb-6">
          <ArrowLeft className="w-4 h-4" /> Back to dashboard
        </Link>

        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-flowlime mb-2">Workflow automation</p>
            <h1 className="text-3xl font-bold text-white">{state.name}</h1>
            <p className="mt-2 text-sm text-flowdark-textSecondary">
              {published ? "Published" : "Draft"} · {STATUS_LABELS[state.automation_status] || "Not analyzed yet"}
            </p>
          </div>
          {published ? (
            <button
              onClick={() => call("publish", () => api.post(`/admin/workflows/${id}/unpublish`))}
              disabled={!!busy}
              className="px-5 py-3 rounded-xl border border-flowdark-border text-white text-sm font-semibold"
            >
              Unpublish to edit
            </button>
          ) : (
            <button
              onClick={() => call("publish", () => api.post(`/admin/workflows/${id}/publish`))}
              disabled={!state.can_publish || !!busy}
              title={state.can_publish ? "" : "Run a successful test first"}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-flowlime text-black text-sm font-semibold disabled:opacity-40"
            >
              <Rocket className="w-4 h-4" /> Publish to marketplace
            </button>
          )}
        </div>

        {error && <div className="mb-6 p-4 rounded-xl border border-red-500/40 bg-red-500/10 text-sm text-red-300">{error}</div>}
        {published && (
          <div className="mb-6 p-4 rounded-xl border border-flowdark-border bg-flowdark-surface text-sm text-flowdark-textSecondary">
            This workflow is live. Unpublish it to change the prompt, inputs or apps.
          </div>
        )}

        {/* Step 1: prompt */}
        <Card step={1} icon={Sparkles} title="Schedule flow prompt" subtitle="Describe what the workflow does. FlowMart detects the inputs and apps it needs.">
          <textarea
            rows={4}
            value={prompt}
            disabled={published}
            onChange={(e) => setPrompt(e.target.value)}
            className="w-full bg-black border border-flowdark-border rounded-lg p-3 text-white disabled:opacity-60"
          />
          <button
            onClick={analyze}
            disabled={published || !!busy || prompt.trim().length < 10}
            className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-flowlime text-black text-sm font-semibold disabled:opacity-40"
          >
            {busy === "analyze" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {busy === "analyze" ? "Analyzing..." : analyzed ? "Re-analyze prompt" : "Analyze prompt"}
          </button>
          {analyzed && <p className="mt-2 text-xs text-flowdark-textSecondary">Re-analyzing replaces the inputs and apps below.</p>}
        </Card>

        {analyzed && (
          <>
            {/* Step 2: inputs */}
            <Card
              step={2}
              icon={ListChecks}
              title="Inputs"
              subtitle="Admin inputs are fixed for every buyer. Buyer inputs are filled in by each buyer; enter a test value to try it yourself."
            >
              {schema.length === 0 && <p className="text-sm text-flowdark-textSecondary mb-3">This workflow needs no inputs.</p>}
              <div className="space-y-3">
                {schema.map((field, index) => {
                  const values = field.scope === "admin" ? adminValues : testValues;
                  const setValues = field.scope === "admin" ? setAdminValues : setTestValues;
                  return (
                    <div key={index} className="grid gap-2 md:grid-cols-12 items-center border border-flowdark-border rounded-xl p-3">
                      <input className={`${input} md:col-span-3`} disabled={published} value={field.label} onChange={(e) => updateField(index, { label: e.target.value })} placeholder="Label" />
                      <input className={`${input} md:col-span-2 font-mono`} disabled={published} value={field.key} onChange={(e) => updateField(index, { key: e.target.value })} placeholder="key" />
                      <select className={`${input} md:col-span-2`} disabled={published} value={field.type} onChange={(e) => updateField(index, { type: e.target.value })}>
                        {FIELD_TYPES.map((t) => <option key={t}>{t}</option>)}
                      </select>
                      <select className={`${input} md:col-span-2`} disabled={published} value={field.scope} onChange={(e) => updateField(index, { scope: e.target.value })}>
                        <option value="buyer">Buyer fills in</option>
                        <option value="admin">Fixed by admin</option>
                      </select>
                      <label className="md:col-span-2 flex items-center gap-2 text-xs text-flowdark-textSecondary">
                        <input type="checkbox" disabled={published} checked={field.required} onChange={(e) => updateField(index, { required: e.target.checked })} />
                        Required
                      </label>
                      <button disabled={published} onClick={() => removeField(index)} className="md:col-span-1 text-red-400 hover:text-red-300 justify-self-end disabled:opacity-40" title="Remove input">
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <input
                        className={`${input} md:col-span-12`}
                        disabled={published}
                        value={values[field.key] || ""}
                        onChange={(e) => setValues({ ...values, [field.key]: e.target.value })}
                        placeholder={field.scope === "admin" ? "Fixed value (same for every buyer)" : "Test value (used only for your test run)"}
                      />
                      {field.description && <p className="md:col-span-12 text-xs text-flowdark-textSecondary">{field.description}</p>}
                    </div>
                  );
                })}
              </div>
              <button disabled={published} onClick={addField} className="mt-3 inline-flex items-center gap-1 text-sm text-flowlime disabled:opacity-40">
                <Plus className="w-4 h-4" /> Add input
              </button>
            </Card>

            {/* Step 3: apps */}
            <Card step={3} icon={Link2} title="Connected apps" subtitle="Pick the account to use for your test run. Buyers connect their own accounts.">
              {state.required_tools.length === 0 && <p className="text-sm text-flowdark-textSecondary">This workflow needs no apps.</p>}
              <div className="space-y-3">
                {(state.tools.length ? state.tools : state.required_tools).map((tool) => (
                  <div key={tool.toolkit} className="flex flex-col md:flex-row md:items-center gap-3 border border-flowdark-border rounded-xl p-3">
                    <img src={tool.logo_url} alt="" className="w-8 h-8 rounded bg-white p-1" />
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-white">{tool.name}</p>
                      {tool.reason && <p className="text-xs text-flowdark-textSecondary">{tool.reason}</p>}
                    </div>
                    {tool.accounts?.length > 0 && (
                      <select
                        className="bg-black border border-flowdark-border rounded-lg p-2 text-sm text-white"
                        disabled={published}
                        value={selected[tool.toolkit] || ""}
                        onChange={(e) => setSelected({ ...selected, [tool.toolkit]: Number(e.target.value) || undefined })}
                      >
                        <option value="">Choose account…</option>
                        {tool.accounts.map((a) => <option key={a.connection_id} value={a.connection_id}>{a.label}</option>)}
                      </select>
                    )}
                    <button
                      disabled={published || !!connecting}
                      onClick={() => connectApp(tool.toolkit)}
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-flowdark-border text-sm text-white disabled:opacity-40"
                    >
                      {connecting === tool.toolkit ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
                      {connecting === tool.toolkit ? "Waiting for login..." : tool.accounts?.length ? "Connect another" : "Connect"}
                    </button>
                  </div>
                ))}
              </div>
            </Card>

            {!published && (
              <div className="mb-6 flex flex-wrap items-center gap-3">
                <button
                  onClick={() => saveSetup(false)}
                  disabled={!!busy}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-flowlime text-black text-sm font-semibold disabled:opacity-40"
                >
                  {busy === "save" ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                  {busy === "save" ? "Saving & generating runbook..." : "Save & generate runbook"}
                </button>
                {state.missing_fields.length > 0 && (
                  <span className="text-xs text-yellow-400">Missing: {state.missing_fields.map((m) => m.label).join(", ")}</span>
                )}
                {state.installation_status === "needs_connection" && state.required_tools.length > 0 && (
                  <span className="text-xs text-yellow-400">Connect and choose an account for every app.</span>
                )}
              </div>
            )}

            {/* Step 4: runbook */}
            <Card step={4} icon={FileText} title="Runbook" subtitle="The exact instructions every run follows. Buyer inputs appear as input.<key>.">
              {state.runbook ? (
                <>
                  <pre className="whitespace-pre-wrap text-xs text-flowdark-text bg-black border border-flowdark-border rounded-lg p-4 max-h-96 overflow-auto">{state.runbook}</pre>
                  {!published && (
                    <button onClick={() => saveSetup(true)} disabled={!!busy} className="mt-3 text-sm text-flowlime disabled:opacity-40">
                      Regenerate runbook
                    </button>
                  )}
                </>
              ) : (
                <p className="text-sm text-flowdark-textSecondary">Generated after every input and app is set up.</p>
              )}
            </Card>

            {/* Step 5: test run */}
            <Card step={5} icon={Play} title="Test run" subtitle="Runs the workflow now with your test values and accounts. Publishing needs one successful test.">
              <button
                onClick={testRun}
                disabled={!state.can_test || running || !!busy}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-flowlime text-black text-sm font-semibold disabled:opacity-40"
              >
                {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                {running ? "Running..." : "Run test now"}
              </button>

              {run && (
                <div className="mt-4 border border-flowdark-border rounded-xl p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold text-white">
                    {running && <Clock3 className="w-4 h-4 text-yellow-400" />}
                    {run.status === "completed" && run.success && <CheckCircle2 className="w-4 h-4 text-flowlime" />}
                    {!running && !(run.status === "completed" && run.success) && <XCircle className="w-4 h-4 text-red-400" />}
                    {running ? `Run ${run.status}` : run.success ? "Test succeeded" : "Test failed"}
                  </p>
                  <RunSteps run={run} />
                  {run.message && <p className="mt-2 text-sm text-flowdark-text whitespace-pre-wrap">{run.message}</p>}
                  {run.error && <p className="mt-2 text-sm text-red-300 whitespace-pre-wrap">{run.error}</p>}
                  {run.result?.tool_log?.length > 0 && (
                    <details className="mt-3">
                      <summary className="text-xs text-flowdark-textSecondary cursor-pointer">
                        Tool calls ({run.result.tool_log.length})
                      </summary>
                      <div className="mt-2 space-y-2">
                        {run.result.tool_log.map((entry, i) => (
                          <div key={i} className="text-xs bg-black border border-flowdark-border rounded-lg p-2">
                            <p className="font-mono text-flowlime">{entry.tool}</p>
                            <p className="font-mono text-flowdark-textSecondary break-all">in: {entry.input}</p>
                            {entry.output && <p className="font-mono text-flowdark-textSecondary break-all">out: {entry.output}</p>}
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              )}
            </Card>
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
