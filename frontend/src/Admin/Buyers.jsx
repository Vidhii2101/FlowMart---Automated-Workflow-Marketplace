import { useEffect, useState } from "react";
import { X } from "lucide-react";
import api from "../Services/api";
import { ORDER_STATUS_STYLES } from "../Services/razorpay";
import { AdminPage, Pager, SearchBox, StatTile } from "./adminUi";
import { date, dateTime, money, orderNumber, useDebounced } from "./adminFormat";

const PAGE_SIZE = 20;
const TX_LABELS = { signup_bonus: "Welcome bonus", topup: "Top-up", workflow_run: "Workflow run" };

export default function Buyers() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const query = useDebounced(search);

  useEffect(() => {
    let alive = true;
    api.get("/admin/buyers", { params: { search: query, status, page, page_size: PAGE_SIZE } })
      .then((res) => { if (alive) { setData(res.data); setError(""); } })
      .catch((err) => alive && setError(err.response?.data?.detail || "Could not load buyers."));
    return () => { alive = false; };
  }, [query, status, page]);

  return (
    <AdminPage title="Buyers" description="Everyone registered as a buyer, with their purchases, spend and credits.">
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <StatTile label="Total buyers" value={data?.total_buyers ?? "—"} />
        <StatTile label="Active buyers" value={data?.active_buyers ?? "—"} />
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search by name or email..." />
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="rounded-xl border border-flowdark-border bg-white px-4 py-2.5 text-sm text-slate-900 outline-none">
          <option value="">All buyers</option>
          <option value="active">Active</option>
          <option value="disabled">Disabled</option>
        </select>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-flowdark-border bg-white">
        {error ? <p className="p-6 text-sm text-red-600">{error}</p> : !data ? <p className="p-6 text-sm text-flowdark-textSecondary">Loading buyers...</p> : data.buyers.length === 0 ? (
          <p className="p-6 text-sm text-flowdark-textSecondary">No buyers match your search.</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="bg-flowdark-surface text-xs uppercase tracking-wider text-flowdark-muted">
                  <tr><th className="px-5 py-3">Buyer</th><th className="px-5 py-3">Joined</th><th className="px-5 py-3">Sign-in</th><th className="px-5 py-3 text-right">Purchases</th><th className="px-5 py-3 text-right">Spent</th><th className="px-5 py-3 text-right">Credits</th><th className="px-5 py-3 text-right">Runs</th><th className="px-5 py-3">Status</th></tr>
                </thead>
                <tbody>
                  {data.buyers.map((b) => (
                    <tr key={b.id} onClick={() => setSelectedId(b.id)} className="cursor-pointer border-t border-flowdark-border hover:bg-flowdark-cardHover">
                      <td className="px-5 py-3"><p className="font-medium text-slate-900">{b.name}</p><p className="text-xs text-flowdark-muted">{b.email}</p></td>
                      <td className="px-5 py-3 text-flowdark-textSecondary">{date(b.created_at)}</td>
                      <td className="px-5 py-3 capitalize text-flowdark-textSecondary">{b.auth_provider}</td>
                      <td className="px-5 py-3 text-right">{b.orders_count}</td>
                      <td className="px-5 py-3 text-right">{money(b.total_spent)}</td>
                      <td className="px-5 py-3 text-right">{b.credits_balance}</td>
                      <td className="px-5 py-3 text-right">{b.runs_count}</td>
                      <td className="px-5 py-3"><ActiveBadge active={b.is_active} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />
          </>
        )}
      </div>

      {selectedId && <BuyerDrawer id={selectedId} onClose={() => setSelectedId(null)} />}
    </AdminPage>
  );
}

function ActiveBadge({ active }) {
  return active
    ? <span className="rounded-full border border-green-300 bg-green-50 px-2.5 py-0.5 text-xs text-green-700">Active</span>
    : <span className="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600">Disabled</span>;
}

function BuyerDrawer({ id, onClose }) {
  const [buyer, setBuyer] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    api.get(`/admin/buyers/${id}`)
      .then((res) => alive && setBuyer(res.data))
      .catch((err) => alive && setError(err.response?.data?.detail || "Could not load this buyer."));
    return () => { alive = false; };
  }, [id]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30" onClick={onClose}>
      <aside className="h-full w-full max-w-2xl overflow-y-auto bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">{buyer?.name || "Buyer"}</h2>
            <p className="text-sm text-flowdark-textSecondary">{buyer?.email}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-flowdark-muted hover:bg-flowdark-surface" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>

        {error && <p className="mt-6 text-sm text-red-600">{error}</p>}
        {!buyer && !error && <p className="mt-6 text-sm text-flowdark-textSecondary">Loading...</p>}

        {buyer && (
          <>
            <div className="mt-5 flex flex-wrap gap-2 text-xs text-flowdark-textSecondary">
              <ActiveBadge active={buyer.is_active} />
              <span className="rounded-full border border-flowdark-border px-2.5 py-0.5 capitalize">{buyer.auth_provider} sign-in</span>
              <span className="rounded-full border border-flowdark-border px-2.5 py-0.5">Joined {date(buyer.created_at)}</span>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Mini label="Purchases" value={buyer.orders_count} />
              <Mini label="Spent" value={money(buyer.total_spent)} />
              <Mini label="Credits" value={buyer.credits_balance} />
              <Mini label="Credits bought" value={buyer.credits_purchased} />
            </div>

            <Section title="Orders" empty="No orders yet." rows={buyer.orders} render={(o) => (
              <Row key={o.id} left={<><p className="font-medium text-slate-900">{o.workflow_name}</p><p className="text-xs text-flowdark-muted">{orderNumber(o.id)} · {dateTime(o.created_at)}</p></>}
                right={<><span className={`rounded-full border px-2 py-0.5 text-xs capitalize ${ORDER_STATUS_STYLES[o.status] || ""}`}>{o.status}</span><span className="font-semibold">{money(o.amount)}</span></>} />
            )} />

            <Section title="Recent runs" empty="No runs yet." rows={buyer.runs} render={(r) => (
              <Row key={r.id} left={<><p className="font-medium text-slate-900">{r.workflow_name}</p><p className="text-xs text-flowdark-muted">{dateTime(r.queued_at)}</p></>}
                right={<span className={`text-xs font-semibold capitalize ${r.status === "completed" && r.success !== false ? "text-green-700" : r.status === "failed" || r.success === false ? "text-red-600" : "text-amber-700"}`}>{r.status === "completed" && r.success === false ? "failed" : r.status}</span>} />
            )} />

            <Section title="Credit history" empty="No credit activity." rows={buyer.credit_transactions} render={(t) => (
              <Row key={t.id} left={<><p className="font-medium text-slate-900">{TX_LABELS[t.type] || t.type}</p><p className="text-xs text-flowdark-muted">{t.description} · {dateTime(t.created_at)}</p></>}
                right={<><span className={`font-semibold ${t.amount >= 0 ? "text-green-700" : "text-red-600"}`}>{t.amount >= 0 ? `+${t.amount}` : t.amount}</span><span className="text-xs text-flowdark-muted">bal {t.balance_after}</span></>} />
            )} />

            <Section title="Credit top-ups" empty="No top-ups." rows={buyer.topups} render={(t) => (
              <Row key={t.id} left={<><p className="font-medium text-slate-900">{t.credits} credits</p><p className="text-xs text-flowdark-muted">{dateTime(t.created_at)}{t.razorpay_payment_id ? ` · ${t.razorpay_payment_id}` : ""}</p></>}
                right={<><span className="text-xs capitalize text-flowdark-textSecondary">{t.status}</span><span className="font-semibold">{money(t.amount)}</span></>} />
            )} />
          </>
        )}
      </aside>
    </div>
  );
}

function Mini({ label, value }) {
  return <div className="rounded-xl border border-flowdark-border p-3"><p className="text-[11px] uppercase tracking-wider text-flowdark-muted">{label}</p><p className="mt-1 text-lg font-bold text-slate-900">{value}</p></div>;
}

function Section({ title, rows, render, empty }) {
  return (
    <section className="mt-6">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <div className="mt-2 rounded-xl border border-flowdark-border">
        {rows.length ? rows.map(render) : <p className="p-4 text-sm text-flowdark-textSecondary">{empty}</p>}
      </div>
    </section>
  );
}

function Row({ left, right }) {
  return <div className="flex items-center justify-between gap-3 border-b border-flowdark-border px-4 py-3 text-sm last:border-0"><div className="min-w-0">{left}</div><div className="flex shrink-0 items-center gap-3">{right}</div></div>;
}
