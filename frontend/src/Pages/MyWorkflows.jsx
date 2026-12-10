import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, Clock3, Play, Workflow, XCircle } from "lucide-react";
import api from "../Services/api";
import BuyerPageLayout, { Panel } from "../Components/BuyerPageLayout";

const SETUP_LABELS = {
  not_started: ["Set up needed", "bg-amber-100 text-amber-700"],
  needs_connection: ["Connect apps", "bg-amber-100 text-amber-700"],
  needs_inputs: ["Fill in inputs", "bg-amber-100 text-amber-700"],
  ready: ["Ready to run", "bg-green-100 text-green-700"],
};

export function RunBadge({ run }) {
  if (!run) return <span className="text-xs text-slate-400">Never run</span>;
  if (run.status === "queued" || run.status === "running")
    return <span className="inline-flex items-center gap-1 text-xs text-blue-600"><Clock3 size={14} /> Running</span>;
  return run.success
    ? <span className="inline-flex items-center gap-1 text-xs text-green-600"><CheckCircle2 size={14} /> Succeeded</span>
    : <span className="inline-flex items-center gap-1 text-xs text-red-600"><XCircle size={14} /> Failed</span>;
}

export default function MyWorkflows() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/my/workflows")
      .then((response) => setItems(response.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <BuyerPageLayout title="My Workflows" description="Connect your apps, fill in your details and run the workflows you purchased.">
      {loading && <Panel className="mt-8 text-center text-slate-500">Loading your workflows...</Panel>}
      {!loading && !items.length && (
        <Panel className="mt-8 text-center">
          <Workflow className="mx-auto h-12 w-12 text-slate-400" />
          <h2 className="mt-4 text-xl font-bold">No workflows yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">Purchase a workflow and it will appear here, ready to set up and run.</p>
          <Link to="/browse" className="mt-6 inline-flex items-center gap-2 rounded-lg bg-flowlime px-4 py-3 text-sm font-bold text-black">Browse Workflows <ArrowRight size={17} /></Link>
        </Panel>
      )}
      <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => {
          const [label, tone] = item.available ? SETUP_LABELS[item.installation_status] || SETUP_LABELS.not_started : ["Unavailable", "bg-slate-100 text-slate-500"];
          return (
            <Panel key={item.workflow_id} className="flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-lg font-bold">{item.name}</h2>
                <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${tone}`}>{label}</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">{item.category}</p>
              <p className="mt-3 line-clamp-3 text-sm text-slate-600">{item.description}</p>
              {!!item.required_tools.length && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {item.required_tools.map((tool) => (
                    <span key={tool.toolkit} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-600">
                      {tool.logo_url && <img src={tool.logo_url} alt="" className="h-3.5 w-3.5" />}{tool.name}
                    </span>
                  ))}
                </div>
              )}
              <div className="mt-auto flex items-center justify-between border-t border-slate-200 pt-4 mt-5">
                <RunBadge run={item.last_run} />
                <Link to={`/my-workflows/${item.workflow_id}`} className="inline-flex items-center gap-2 rounded-lg bg-flowlime px-3 py-2 text-xs font-bold text-black">
                  <Play size={14} /> {item.installation_status === "ready" ? "Open & run" : "Set up"}
                </Link>
              </div>
            </Panel>
          );
        })}
      </div>
    </BuyerPageLayout>
  );
}
