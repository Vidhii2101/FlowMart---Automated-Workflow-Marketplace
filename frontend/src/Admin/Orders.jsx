import { useEffect, useState } from "react";
import { X } from "lucide-react";
import api from "../Services/api";
import { ORDER_STATUS_STYLES } from "../Services/razorpay";
import { AdminPage, Pager, SearchBox, StatTile } from "./adminUi";
import { dateTime, money, orderNumber, useDebounced } from "./adminFormat";

const PAGE_SIZE = 20;
const STATUSES = [
  ["", "All"],
  ["completed", "Completed"],
  ["pending", "Pending"],
  ["failed", "Failed"],
  ["refunded", "Refunded"],
];

function StatusBadge({ status }) {
  return <span className={`rounded-full border px-2.5 py-0.5 text-xs capitalize ${ORDER_STATUS_STYLES[status] || ORDER_STATUS_STYLES.pending}`}>{status}</span>;
}

export default function Orders() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const query = useDebounced(search);

  useEffect(() => {
    api.get("/admin/orders/stats").then((res) => setStats(res.data)).catch(() => {});
  }, []);

  useEffect(() => {
    let alive = true;
    api.get("/admin/orders", { params: { search: query, status, page, page_size: PAGE_SIZE } })
      .then((res) => { if (alive) { setData(res.data); setError(""); } })
      .catch((err) => alive && setError(err.response?.data?.detail || "Could not load orders."));
    return () => { alive = false; };
  }, [query, status, page]);

  const counts = stats ? { completed: stats.total_orders, pending: stats.pending_orders, failed: stats.failed_orders, refunded: stats.refunded_orders } : {};

  return (
    <AdminPage title="Orders" description="Every workflow purchase and its Razorpay payment.">
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Completed orders" value={stats ? stats.total_orders : "—"} />
        <StatTile label="Workflow revenue" value={stats ? money(stats.revenue) : "—"} />
        <StatTile label="Credit top-up revenue" value={stats ? money(stats.credit_revenue) : "—"} />
        <StatTile label="Pending / failed" value={stats ? `${stats.pending_orders} / ${stats.failed_orders}` : "—"} />
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {STATUSES.map(([value, label]) => (
          <button
            key={value || "all"}
            type="button"
            onClick={() => { setStatus(value); setPage(1); }}
            className={`rounded-lg border px-3.5 py-1.5 text-sm font-medium transition ${status === value ? "border-flowlime bg-flowlime/10 text-flowlime" : "border-flowdark-border bg-white text-flowdark-textSecondary hover:border-flowlime/60"}`}
          >
            {label}{value && counts[value] !== undefined ? ` (${counts[value]})` : ""}
          </button>
        ))}
      </div>

      <div className="mt-3">
        <SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search by buyer, email, workflow, order number (#ORD0012) or Razorpay order id..." />
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-flowdark-border bg-white">
        {error ? <p className="p-6 text-sm text-red-600">{error}</p> : !data ? <p className="p-6 text-sm text-flowdark-textSecondary">Loading orders...</p> : data.items.length === 0 ? (
          <p className="p-6 text-sm text-flowdark-textSecondary">No orders match these filters.</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-flowdark-surface text-xs uppercase tracking-wider text-flowdark-muted">
                  <tr><th className="px-5 py-3">Order</th><th className="px-5 py-3">Workflow</th><th className="px-5 py-3">Buyer</th><th className="px-5 py-3">Date</th><th className="px-5 py-3">Payment</th><th className="px-5 py-3 text-right">Amount</th><th className="px-5 py-3">Status</th></tr>
                </thead>
                <tbody>
                  {data.items.map((o) => (
                    <tr key={o.id} onClick={() => setSelectedId(o.id)} className="cursor-pointer border-t border-flowdark-border hover:bg-flowdark-cardHover">
                      <td className="px-5 py-3 font-medium text-slate-900">{orderNumber(o.id)}</td>
                      <td className="px-5 py-3 text-slate-900">{o.workflow_name}</td>
                      <td className="px-5 py-3"><p className="text-slate-900">{o.buyer_name}</p><p className="text-xs text-flowdark-muted">{o.buyer_email}</p></td>
                      <td className="px-5 py-3 text-flowdark-textSecondary">{dateTime(o.paid_at || o.created_at)}</td>
                      <td className="px-5 py-3 text-xs text-flowdark-textSecondary">{o.razorpay_payment_id ? <>{o.razorpay_payment_id}{o.payment_method ? <span className="block uppercase">{o.payment_method}</span> : null}</> : Number(o.amount) === 0 ? "Free" : "—"}</td>
                      <td className="px-5 py-3 text-right font-semibold text-slate-900">{money(o.amount)}</td>
                      <td className="px-5 py-3"><StatusBadge status={o.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />
          </>
        )}
      </div>

      {selectedId && <OrderDrawer id={selectedId} onClose={() => setSelectedId(null)} />}
    </AdminPage>
  );
}

function OrderDrawer({ id, onClose }) {
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    api.get(`/admin/orders/${id}`)
      .then((res) => alive && setOrder(res.data))
      .catch((err) => alive && setError(err.response?.data?.detail || "Could not load this order."));
    return () => { alive = false; };
  }, [id]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30" onClick={onClose}>
      <aside className="h-full w-full max-w-xl overflow-y-auto bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Order {orderNumber(id)}</h2>
            {order && <p className="text-sm text-flowdark-textSecondary">{order.workflow_name}</p>}
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-flowdark-muted hover:bg-flowdark-surface" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>

        {error && <p className="mt-6 text-sm text-red-600">{error}</p>}
        {!order && !error && <p className="mt-6 text-sm text-flowdark-textSecondary">Loading...</p>}

        {order && (
          <>
            <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <Field label="Status" value={<StatusBadge status={order.status} />} />
              <Field label="Amount" value={money(order.amount)} />
              <Field label="Buyer" value={<>{order.buyer_name}<span className="block text-xs text-flowdark-muted">{order.buyer_email}</span></>} />
              <Field label="Created" value={dateTime(order.created_at)} />
              <Field label="Paid" value={dateTime(order.paid_at)} />
              <Field label="Razorpay order" value={order.razorpay_order_id || "—"} />
            </dl>

            <h3 className="mt-8 text-sm font-semibold text-slate-900">Payment attempts</h3>
            <div className="mt-2 rounded-xl border border-flowdark-border">
              {order.payments.length === 0 ? <p className="p-4 text-sm text-flowdark-textSecondary">No payment attempts{Number(order.amount) === 0 ? " (free workflow)" : ""}.</p> : order.payments.map((p) => (
                <div key={p.id} className="border-b border-flowdark-border px-4 py-3 text-sm last:border-0">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium capitalize text-slate-900">{p.status}{p.method ? ` · ${p.method}` : ""}</span>
                    <span className="font-semibold">{money(p.amount)}</span>
                  </div>
                  <p className="mt-1 text-xs text-flowdark-muted">{p.razorpay_order_id}{p.razorpay_payment_id ? ` · ${p.razorpay_payment_id}` : ""}</p>
                  <p className="text-xs text-flowdark-muted">{dateTime(p.created_at)}</p>
                  {(p.error_code || p.error_description) && <p className="mt-1 text-xs text-red-600">{p.error_description || p.error_code}</p>}
                </div>
              ))}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

function Field({ label, value }) {
  return <div><dt className="text-xs uppercase tracking-wider text-flowdark-muted">{label}</dt><dd className="mt-0.5 break-all text-slate-900">{value}</dd></div>;
}
