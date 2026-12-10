import {
  ArrowRight,
  BarChart3,
  Package,
  Users,
  Workflow,
  Plus,
  Activity,
  CheckCircle2,
  Clock3,
  Pencil,
  Trash2,
  Sparkles,
  Mail,
} from "lucide-react";

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import Navbar from "../Components/Navbar";
import Footer from "../Components/Footer";
import api from "../Services/api";
import { ORDER_STATUS_STYLES } from "../Services/razorpay";

const AUTOMATION_LABELS = {
  analyzing: "Analyzing",
  needs_setup: "Needs setup",
  runbook_ready: "Ready to test",
  tested: "Tested",
};

function AdminDashboard() {
  const navigate = useNavigate();
  const [workflows, setWorkflows] = useState([]);
const [buyers, setBuyers] = useState([]);
const [loading, setLoading] = useState(true);
const [buyersLoading, setBuyersLoading] = useState(true);
const [error, setError] = useState("");
const [buyersError, setBuyersError] = useState("");
const [orders, setOrders] = useState([]);
const [orderStats, setOrderStats] = useState({ total_orders: 0, revenue: 0 });
const [unreadMessages, setUnreadMessages] = useState(0);
const [formOpen, setFormOpen] = useState(false);
const [editingId, setEditingId] = useState(null);
const [form, setForm] = useState({ name: "", description: "", category: "", price: "", prompt: "" });
const [saving, setSaving] = useState(false);

  // Temporary stats for now
  const stats = [
    {
      title: "Total Workflows",
      value: workflows.length,
      icon: Workflow,
    },
    {
  title: "Total Buyers",
  value: buyers.length,
  icon: Users,
},
    {
      title: "Total Orders",
      value: orderStats.total_orders,
      icon: Package,
    },
    {
      title: "Revenue",
      value: `₹${Number(orderStats.revenue || 0).toFixed(2)}`,
      icon: BarChart3,
    },
  ];

  // Fetch workflows from FastAPI
  const fetchWorkflows = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/workflows/");

      setWorkflows(response.data);
    } catch (err) {
      console.error("Error fetching workflows:", err);

      setError(
        err.response?.data?.detail ||
          "Unable to load workflows."
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchBuyers = async () => {
  try {
    setBuyersLoading(true);
    setBuyersError("");

    const response = await api.get("/admin/buyers", { params: { page_size: 10 } });

    setBuyers(response.data.buyers || []);
  } catch (err) {
    console.error("Error fetching buyers:", err);

    setBuyersError(
      err.response?.data?.detail ||
        "Unable to load registered buyers."
    );
  } finally {
    setBuyersLoading(false);
  }
};
const fetchOrders = async () => {
  try {
    const [ordersResponse, statsResponse] = await Promise.all([
      api.get("/admin/orders", { params: { page_size: 5 } }),
      api.get("/admin/orders/stats"),
    ]);
    setOrders(ordersResponse.data.items || []);
    setOrderStats(statsResponse.data);
  } catch (err) {
    console.error("Error fetching orders:", err);
  }
};
useEffect(() => {
  fetchWorkflows();
  fetchBuyers();
  fetchOrders();
  api.get("/admin/contact-messages", { params: { page_size: 1 } })
    .then((res) => setUnreadMessages(res.data.unread || 0))
    .catch(() => {});
}, []);

const openCreate = () => {
  setEditingId(null);
  setForm({ name: "", description: "", category: "", price: "", prompt: "" });
  setFormOpen(true);
};

const openEdit = (workflow) => {
  setEditingId(workflow.id);
  setForm({ name: workflow.name, description: workflow.description, category: workflow.category, price: workflow.price });
  setFormOpen(true);
};

const saveWorkflow = async (event) => {
  event.preventDefault();
  setSaving(true);
  try {
    const { prompt, ...listing } = form;
    if (editingId) {
      await api.put(`/workflows/${editingId}`, { ...listing, price: Number(form.price) });
      setFormOpen(false);
      await fetchWorkflows();
    } else {
      // The workflow is the schedule flow: create it with its prompt,
      // then continue straight into the automation setup.
      const response = await api.post("/workflows/", { ...listing, prompt, price: Number(form.price) });
      navigate(`/admin/workflows/${response.data.id}/setup`);
    }
  } catch (err) {
    const detail = err.response?.data?.detail;
    alert(Array.isArray(detail) ? detail.map((d) => d.msg).join("\n") : detail || "Unable to save workflow.");
  } finally {
    setSaving(false);
  }
};

  // Delete workflow
  const handleDelete = async (workflowId) => {
    const confirmDelete = window.confirm(
      "Are you sure you want to delete this workflow?"
    );

    if (!confirmDelete) {
      return;
    }

    try {
      await api.delete(`/workflows/${workflowId}`);

      // Remove deleted workflow from UI
      setWorkflows((previousWorkflows) =>
        previousWorkflows.filter(
          (workflow) => workflow.id !== workflowId
        )
      );
    } catch (err) {
      console.error("Error deleting workflow:", err);

      alert(
        err.response?.data?.detail ||
          "Unable to delete workflow."
      );
    }
  };

  return (
    <div className="min-h-screen bg-flowdark text-flowdark-text">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-14">

        {/* Header */}
        <section className="mb-10">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">

            <div>
              <div className="flex items-center gap-2 mb-4">
                <Activity className="w-4 h-4 text-flowlime" />

                <span className="text-xs font-semibold uppercase tracking-widest text-flowlime">
                  Admin Panel
                </span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white">
                FlowMart Dashboard
              </h1>

              <p className="mt-4 text-sm sm:text-base text-flowdark-textSecondary">
                Manage workflows, buyers, and orders from one place.
              </p>
            </div>

            {/* Add Workflow */}
            <button
              onClick={openCreate}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-flowlime text-black text-sm font-semibold hover:opacity-90 transition"
            >
              <Plus className="w-4 h-4" />
              Add Workflow
            </button>

          </div>
        </section>

        {formOpen && (
          <form onSubmit={saveWorkflow} className="mb-10 bg-flowdark-card border border-flowdark-border rounded-2xl p-6 grid gap-3 md:grid-cols-2">
            <h2 className="md:col-span-2 text-xl font-semibold text-white">{editingId ? "Edit Workflow" : "Add Workflow"}</h2>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Workflow name" className="bg-black border border-flowdark-border rounded-lg p-3 text-white" />
            <input required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Category" className="bg-black border border-flowdark-border rounded-lg p-3 text-white" />
            <input required type="number" min="0" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="Price" className="bg-black border border-flowdark-border rounded-lg p-3 text-white" />
            <textarea required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Description (shown to buyers)" className="bg-black border border-flowdark-border rounded-lg p-3 text-white md:col-span-2" />
            {!editingId && (
              <div className="md:col-span-2">
                <label className="flex items-center gap-2 text-sm font-medium text-white mb-2">
                  <Sparkles className="w-4 h-4 text-flowlime" />
                  Schedule flow prompt
                </label>
                <textarea
                  required
                  minLength={10}
                  rows={4}
                  value={form.prompt}
                  onChange={(e) => setForm({ ...form, prompt: e.target.value })}
                  placeholder="Describe what this workflow should do, e.g. Read new rows from my sales sheet, summarize them and email the summary to the recipient."
                  className="w-full bg-black border border-flowdark-border rounded-lg p-3 text-white"
                />
                <p className="mt-1 text-xs text-flowdark-textSecondary">
                  After saving, FlowMart analyzes this prompt and walks you through inputs, connected apps, the runbook and a test run.
                </p>
              </div>
            )}
            <div className="md:col-span-2 flex gap-3">
              <button disabled={saving} className="px-4 py-2 rounded-lg bg-flowlime text-black font-semibold disabled:opacity-60">
                {saving ? "Saving..." : editingId ? "Save" : "Create & set up automation"}
              </button>
              <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-lg border border-flowdark-border text-white">Cancel</button>
            </div>
          </form>
        )}

        {/* Stats */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-12">

          {stats.map((stat) => {
            const Icon = stat.icon;

            return (
              <div
                key={stat.title}
                className="bg-flowdark-card border border-flowdark-border rounded-2xl p-6"
              >
                <div className="flex items-start justify-between">

                  <div>
                    <p className="text-sm text-flowdark-textSecondary">
                      {stat.title}
                    </p>

                    <h2 className="text-3xl font-bold text-white mt-2">
                      {stat.value}
                    </h2>
                  </div>

                  <div className="w-10 h-10 rounded-xl bg-flowdark-surface border border-flowdark-border flex items-center justify-center">
                    <Icon className="w-5 h-5 text-flowlime" />
                  </div>

                </div>
              </div>
            );
          })}

        </section>

        {/* Workflow Management */}
        <section id="workflows" className="mb-10 scroll-mt-20">

          <div className="flex items-center justify-between mb-5">

            <div>
              <h2 className="text-xl sm:text-2xl font-semibold text-white">
                Workflow Management
              </h2>

              <p className="text-sm text-flowdark-textSecondary mt-1">
                Create and manage automation workflows.
              </p>
            </div>

            <button
              onClick={fetchWorkflows}
              className="hidden sm:flex items-center gap-1 text-sm text-flowdark-textSecondary hover:text-flowlime transition"
            >
              Refresh
              <ArrowRight className="w-4 h-4" />
            </button>

          </div>

          <div className="bg-flowdark-card border border-flowdark-border rounded-2xl overflow-hidden">

            {/* Loading */}
            {loading && (
              <div className="p-8 text-center text-flowdark-textSecondary">
                Loading workflows...
              </div>
            )}

            {/* Error */}
            {!loading && error && (
              <div className="p-8 text-center text-red-400">
                {error}
              </div>
            )}

            {/* No workflows */}
            {!loading && !error && workflows.length === 0 && (
              <div className="p-8 text-center text-flowdark-textSecondary">
                No workflows found.
              </div>
            )}

            

            {/* Workflows */}
            {!loading &&
              !error &&
              workflows.map((workflow, index) => (
                <div
                  key={workflow.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 ${
                    index !== workflows.length - 1
                      ? "border-b border-flowdark-border"
                      : ""
                  }`}
                >

                  <div className="flex items-center gap-4">

                    <div className="w-11 h-11 rounded-xl bg-flowdark-surface border border-flowdark-border flex items-center justify-center">
                      <Workflow className="w-5 h-5 text-flowlime" />
                    </div>

                    <div>
                      <h3 className="text-sm font-semibold text-white">
                        {workflow.name}
                      </h3>

                      <p className="text-xs text-flowdark-muted mt-1">
                        {workflow.category}
                      </p>

                      <p className="text-xs text-flowdark-textSecondary mt-1">
                        ₹{workflow.price}
                      </p>
                    </div>

                  </div>

                  <div className="flex items-center gap-4">

                    {workflow.status === "published" ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-flowlime">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Published
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs text-yellow-400">
                        <Clock3 className="w-3.5 h-3.5" />
                        Draft{workflow.automation_status ? ` · ${AUTOMATION_LABELS[workflow.automation_status] || workflow.automation_status}` : ""}
                      </span>
                    )}

                    {/* Automation setup */}
                    <button
                      onClick={() => navigate(`/admin/workflows/${workflow.id}/setup`)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-white hover:text-flowlime transition"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Automation
                    </button>

                    {/* Edit */}
                    <button
                      onClick={() => openEdit(workflow)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-white hover:text-flowlime transition"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>

                    {/* Delete */}
                    <button
                      onClick={() =>
                        handleDelete(workflow.id)
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-red-400 hover:text-red-300 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>

                  </div>

                </div>
              ))}

          </div>

        </section>

{/* Registered Buyers */}
<section className="mb-10">
  <div className="mb-5">
    <h2 className="text-xl sm:text-2xl font-semibold text-white">
      Registered Buyers
    </h2>
    <p className="text-sm text-flowdark-textSecondary mt-1">
      The 10 most recent buyers. Open Manage Buyers below to see everyone.
    </p>
  </div>

  <div className="bg-flowdark-card border border-flowdark-border rounded-2xl overflow-hidden">
    {buyersLoading ? (
      <p className="p-6 text-flowdark-textSecondary">
        Loading registered buyers...
      </p>
    ) : buyersError ? (
      <p className="p-6 text-red-400">{buyersError}</p>
    ) : buyers.length === 0 ? (
      <p className="p-6 text-flowdark-textSecondary">
        No registered buyers found.
      </p>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="border-b border-flowdark-border">
            <tr className="text-sm text-flowdark-textSecondary">
              <th className="p-4">ID</th>
              <th className="p-4">Name</th>
              <th className="p-4">Email</th>
              <th className="p-4">Role</th>
            </tr>
          </thead>

          <tbody>
            {buyers.map((buyer) => (
              <tr
                key={buyer.id}
                className="border-b border-flowdark-border last:border-0"
              >
                <td className="p-4 text-sm text-white">
                  {buyer.id}
                </td>
                <td className="p-4 text-sm text-white">
                  {buyer.name}
                </td>
                <td className="p-4 text-sm text-flowdark-textSecondary">
                  {buyer.email}
                </td>
                <td className="p-4 text-sm text-flowlime">
                  {buyer.role}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </div>
</section>
        {/* Recent Orders */}
        <section className="mb-12">

          <div className="flex items-center justify-between mb-5">

            <div>
              <h2 className="text-xl sm:text-2xl font-semibold text-white">
                Recent Orders
              </h2>

              <p className="text-sm text-flowdark-textSecondary mt-1">
                View the latest workflow purchases.
              </p>
            </div>


          </div>

          <div className="bg-flowdark-card border border-flowdark-border rounded-2xl overflow-hidden">
            {orders.length === 0 ? <p className="p-6 text-sm text-flowdark-textSecondary">No orders found.</p> : orders.slice(0, 5).map((order) => (
              <div key={order.id} className="flex items-center justify-between p-4 border-b border-flowdark-border last:border-0">
                <div><p className="text-sm font-medium text-white">{order.workflow_name}</p><p className="text-xs text-flowdark-muted">{order.buyer_name} · {order.buyer_email}</p>{order.razorpay_payment_id && <p className="text-xs text-flowdark-muted">{order.razorpay_payment_id}{order.payment_method ? ` · ${order.payment_method}` : ""}</p>}</div>
                <div className="flex items-center gap-3"><span className={`rounded-full border px-2.5 py-0.5 text-xs capitalize ${ORDER_STATUS_STYLES[order.status] || ORDER_STATUS_STYLES.pending}`}>{order.status}</span><span className="text-sm text-flowlime">₹{Number(order.amount).toFixed(2)}</span></div>
              </div>
            ))}
          </div>

        </section>

        {/* Quick Actions */}
        <section>

          <h2 className="text-xl sm:text-2xl font-semibold text-white mb-5">
            Quick Actions
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">

            {/* Workflows */}
            <button type="button" onClick={() => document.getElementById("workflows")?.scrollIntoView({ behavior: "smooth" })} className="group text-left bg-flowdark-card border border-flowdark-border rounded-2xl p-6 hover:border-flowlime/40 transition">

              <Workflow className="w-6 h-6 text-flowlime mb-5" />

              <h3 className="font-semibold text-white">
                Manage Workflows
              </h3>

              <p className="text-sm text-flowdark-textSecondary mt-2">
                Add, edit, and manage your workflow library.
              </p>

              <div className="flex items-center gap-1 mt-5 text-sm text-white group-hover:text-flowlime transition">
                Manage
                <ArrowRight className="w-4 h-4" />
              </div>

            </button>

            {/* Buyers */}
            <button type="button" onClick={() => navigate("/admin/buyers")} className="group text-left bg-flowdark-card border border-flowdark-border rounded-2xl p-6 hover:border-flowlime/40 transition">

              <Users className="w-6 h-6 text-flowlime mb-5" />

              <h3 className="font-semibold text-white">
                Manage Buyers
              </h3>

              <p className="text-sm text-flowdark-textSecondary mt-2">
                View registered buyers and their account information.
              </p>

              <div className="flex items-center gap-1 mt-5 text-sm text-white group-hover:text-flowlime transition">
                View Buyers
                <ArrowRight className="w-4 h-4" />
              </div>

            </button>

            {/* Orders */}
            <button type="button" onClick={() => navigate("/admin/orders")} className="group text-left bg-flowdark-card border border-flowdark-border rounded-2xl p-6 hover:border-flowlime/40 transition">

              <Package className="w-6 h-6 text-flowlime mb-5" />

              <h3 className="font-semibold text-white">
                Manage Orders
              </h3>

              <p className="text-sm text-flowdark-textSecondary mt-2">
                Track purchases and manage order information.
              </p>

              <div className="flex items-center gap-1 mt-5 text-sm text-white group-hover:text-flowlime transition">
                View Orders
                <ArrowRight className="w-4 h-4" />
              </div>

            </button>

            {/* Messages */}
            <button type="button" onClick={() => navigate("/admin/messages")} className="group text-left bg-flowdark-card border border-flowdark-border rounded-2xl p-6 hover:border-flowlime/40 transition">

              <div className="flex items-start justify-between mb-5">
                <Mail className="w-6 h-6 text-flowlime" />
                {unreadMessages > 0 && <span className="rounded-full bg-flowlime px-2.5 py-0.5 text-xs font-bold text-white">{unreadMessages} new</span>}
              </div>

              <h3 className="font-semibold text-white">
                Messages
              </h3>

              <p className="text-sm text-flowdark-textSecondary mt-2">
                Read and reply to messages from the Contact page.
              </p>

              <div className="flex items-center gap-1 mt-5 text-sm text-white group-hover:text-flowlime transition">
                View Messages
                <ArrowRight className="w-4 h-4" />
              </div>

            </button>

          </div>

        </section>

      </main>

      <Footer />
    </div>
  );
}

export default AdminDashboard;
