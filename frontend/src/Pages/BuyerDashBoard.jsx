import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Bell, ChevronRight, Grid2X2, Heart, LayoutDashboard, LogOut,
  Menu, Package, Search, Settings, ShoppingCart, Sparkles, UserRound,
  WalletCards, Workflow, X, Zap,
} from "lucide-react";
import api from "../Services/api";
import { isOwned, ORDER_STATUS_STYLES } from "../Services/razorpay";

const fallbackWorkflows = [
  { id: 1, name: "Gmail to Google Drive", category: "Productivity", description: "Automatically save email attachments to organized folders.", price: 9 },
  { id: 2, name: "Shopify Order Notification", category: "E-commerce", description: "Send instant notifications when a new order arrives.", price: 15 },
  { id: 3, name: "Google Forms to Sheets", category: "Data Automation", description: "Automatically store form responses in Google Sheets.", price: 12 },
];

function getStoredUser() {
  const value = localStorage.getItem("user") || sessionStorage.getItem("user");
  try { return value ? JSON.parse(value) : null; } catch { return null; }
}

export default function BuyerDashboard() {
  const navigate = useNavigate();
  const location = useLocation();
  const [user] = useState(getStoredUser);
  const [workflows, setWorkflows] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => {
    let mounted = true;
    Promise.all([api.get("/workflows/"), api.get("/orders/me")])
      .then(([workflowResponse, orderResponse]) => {
        if (!mounted) return;
        setWorkflows(workflowResponse.data);
        setOrders(orderResponse.data);
      })
      .catch(() => mounted && setWorkflows(fallbackWorkflows))
      .finally(() => mounted && setLoading(false));
    return () => { mounted = false; };
  }, []);

  const availableWorkflows = workflows.length ? workflows : fallbackWorkflows;
  const recommendations = availableWorkflows.slice(0, 3);
  const userName = user?.name?.split(" ")[0] || "there";
  const initials = user?.name ? user.name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase() : "U";
  const ownedOrders = useMemo(() => orders.filter(isOwned), [orders]);
  const purchasedIds = useMemo(() => new Set(ownedOrders.map((order) => order.workflow_id)), [ownedOrders]);

  const logout = () => { localStorage.clear(); sessionStorage.clear(); navigate("/login"); };
  const submitSearch = (event) => {
    event.preventDefault();
    navigate(`/browse${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ""}`);
  };

  const navItems = [
    { label: "Dashboard", icon: LayoutDashboard, to: "/dashboard" },
    { label: "My Workflows", icon: Workflow, to: "/my-workflows" },
    { label: "Browse Workflows", icon: Search, to: "/browse" },
    { label: "Categories", icon: Grid2X2, to: "/categories" },
    { label: "My Orders", icon: Package, to: "/orders" },
    { label: "Favorites", icon: Heart, to: "/favorites" },
    { label: "Wallet", icon: WalletCards, to: "/wallet" },
    { label: "Profile", icon: UserRound, to: "/profile" },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="pointer-events-none fixed inset-0 overflow-hidden"><div className="absolute -right-40 -top-44 h-[620px] w-[900px] rounded-full bg-flowlime/10 blur-[120px]" /><div className="absolute left-1/3 top-[28rem] h-80 w-80 rounded-full bg-emerald-500/5 blur-[100px]" /></div>

      <aside className={`fixed inset-y-0 left-0 z-50 w-64 border-r border-slate-200 bg-white/95 px-4 py-5 backdrop-blur-xl transition-transform lg:translate-x-0 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between px-3"><Link to="/dashboard" className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-flowlime text-black shadow-[0_0_24px_rgba(183,255,60,.3)]"><Zap className="h-6 w-6 fill-current" /></span><span><span className="block text-xl font-black tracking-tight">FLOW<span className="text-flowlime">MART</span></span><span className="block text-[10px] uppercase tracking-[.28em] text-slate-400">User portal</span></span></Link><button onClick={() => setSidebarOpen(false)} className="text-slate-400 lg:hidden" aria-label="Close menu"><X size={20} /></button></div>
          <nav className="mt-10 space-y-2">{navItems.map(({ label, icon: Icon, to }) => { const active = label === "Dashboard" && location.pathname === "/dashboard" && !location.hash; return <Link key={label} to={to} onClick={() => setSidebarOpen(false)} className={`group flex items-center gap-4 rounded-xl px-4 py-3 text-sm transition ${active ? "border border-flowlime/70 bg-flowlime/15 font-semibold text-white shadow-[0_0_22px_rgba(183,255,60,.12)]" : "text-slate-300 hover:bg-white/5 hover:text-flowlime"}`}><Icon size={21} className={active ? "text-flowlime" : "text-slate-300 group-hover:text-flowlime"} />{label}</Link>; })}<button onClick={logout} className="group flex w-full items-center gap-4 rounded-xl px-4 py-3 text-left text-sm text-slate-300 transition hover:bg-red-500/10 hover:text-red-300"><LogOut size={21} /> Logout</button></nav>
          <div className="mt-auto rounded-2xl border border-flowlime/30 bg-gradient-to-br from-flowlime/10 to-emerald-500/5 p-5 shadow-[0_0_26px_rgba(183,255,60,.06)]"><Sparkles className="h-6 w-6 text-flowlime" /><h3 className="mt-4 font-bold text-flowlime">Go Pro</h3><p className="mt-2 text-xs leading-5 text-slate-300">Get exclusive workflows, discounts, and early access to new templates.</p><button className="mt-4 w-full rounded-lg bg-flowlime px-3 py-2.5 text-xs font-bold text-black transition hover:bg-flowlime-hover">Upgrade Now <ChevronRight className="ml-1 inline h-4 w-4" /></button></div>
        </div>
      </aside>

      <div className="relative min-h-screen lg:pl-64">
        <header className="sticky top-0 z-40 border-b border-white/10 bg-[#091010]/85 backdrop-blur-xl"><div className="flex h-[78px] items-center gap-4 px-5 sm:px-8"><button onClick={() => setSidebarOpen(true)} className="text-slate-300 lg:hidden" aria-label="Open menu"><Menu /></button><form onSubmit={submitSearch} className="flex max-w-2xl flex-1 items-center rounded-xl border border-slate-600/70 bg-[#11191a]/80 px-4 py-2.5 focus-within:border-flowlime/60"><Search className="h-5 w-5 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} className="w-full bg-transparent px-3 text-sm text-white outline-none placeholder:text-slate-400" placeholder="Search workflows, categories, or keywords..." /><kbd className="hidden rounded-md border border-white/10 bg-white/5 px-2 py-1 text-xs text-slate-400 sm:block">Ctrl&nbsp; K</kbd></form><button className="relative hidden text-slate-300 hover:text-flowlime sm:block" aria-label="Notifications"><Bell /><span className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full bg-red-400 ring-2 ring-[#091010]" /></button><div className="flex items-center gap-3 border-l border-white/10 pl-3 sm:pl-5"><div className="flex h-10 w-10 items-center justify-center rounded-full border border-flowlime/60 bg-flowlime/10 font-semibold text-flowlime">{initials}</div><div className="hidden min-w-0 sm:block"><p className="truncate text-sm font-semibold">{user?.name || "FlowMart User"}</p><p className="truncate text-xs text-slate-400">{user?.email || "user@example.com"}</p></div><Settings size={17} className="hidden text-slate-400 md:block" /></div></div></header>

        <main className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8 lg:px-10">
          <section className="flex flex-col justify-between gap-6 md:flex-row md:items-end"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-flowlime">Dashboard</p><h1 className="mt-3 text-4xl font-black tracking-tight sm:text-5xl">Welcome back, <span className="text-flowlime">{userName}</span> <span className="inline-block">👋</span></h1><p className="mt-3 text-base text-slate-400">Discover and automate your work with ready-to-use workflows.</p></div><div className="rounded-2xl border border-flowlime/30 bg-flowlime/10 px-6 py-4 text-sm text-slate-200 shadow-[0_0_28px_rgba(183,255,60,.08)]"><Sparkles className="mr-2 inline h-5 w-5 text-flowlime" />“Automate Smarter.<br /><span className="pl-7">Work Better.”</span></div></section>

          <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><StatCard icon={ShoppingCart} label="Purchased Workflows" value={ownedOrders.length} trend="Ready in your library" tone="lime" /><StatCard icon={Workflow} label="Active Automations" value={ownedOrders.length} trend="Completed purchases" tone="green" /><StatCard icon={Heart} label="Saved Favorites" value="0" trend="Save workflows to see them here" tone="rose" /><StatCard icon={WalletCards} label="Wallet Credits" value="₹0.00" trend="Demo wallet" tone="green" action="+ Add Credits" /></section>

          <section className="mt-5 rounded-2xl border border-white/15 bg-[#0e1516]/80 p-4 shadow-2xl sm:p-5"><div className="flex items-start justify-between gap-4 px-1 pb-4 sm:px-2"><div><h2 className="text-xl font-bold">Recommended for You</h2><p className="mt-1 text-sm text-slate-400">Handpicked workflows based on your interests and purchases.</p></div><Link to="/browse" className="hidden items-center gap-2 text-sm font-semibold text-flowlime sm:flex">View All <ChevronRight size={18} /></Link></div>{loading ? <p className="p-8 text-center text-sm text-slate-400">Loading recommendations...</p> : <div className="grid gap-4 lg:grid-cols-3">{recommendations.map((workflow) => <RecommendationCard key={workflow.id} workflow={workflow} owned={purchasedIds.has(workflow.id)} />)}</div>}</section>

          <section className="mt-5 grid gap-5 xl:grid-cols-[1.45fr_1fr]" id="orders"><div className="overflow-hidden rounded-2xl border border-white/15 bg-[#0e1516]/80"><div className="flex items-center justify-between border-b border-white/10 px-5 py-4"><div><h2 className="text-xl font-bold">Recent Purchases</h2><p className="mt-1 text-sm text-slate-400">Your latest workflow purchases and order status.</p></div><Link to="#orders" className="hidden items-center gap-1 text-sm font-semibold text-flowlime sm:flex">View All <ChevronRight size={18} /></Link></div>{orders.length === 0 ? <p className="p-8 text-sm text-slate-400">Your purchases will appear here.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-white/[.03] text-xs uppercase tracking-wider text-slate-400"><tr><th className="px-5 py-3">Order ID</th><th className="px-5 py-3">Workflow Title</th><th className="px-5 py-3">Date</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Action</th></tr></thead><tbody>{orders.slice(0, 5).map((order) => <tr key={order.id} className="border-t border-white/10 text-slate-200"><td className="px-5 py-3 text-slate-400">#ORD{String(order.id).padStart(4, "0")}</td><td className="px-5 py-3 font-medium">{order.workflow_name}</td><td className="px-5 py-3 text-slate-400">{new Date(order.created_at).toLocaleDateString()}</td><td className="px-5 py-3"><span className={`rounded-full border px-3 py-1 text-xs capitalize ${ORDER_STATUS_STYLES[order.status] || ORDER_STATUS_STYLES.pending}`}>{order.status}</span></td><td className="px-5 py-3">{isOwned(order) ? <Link to={`/my-workflows/${order.workflow_id}`} className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs hover:border-flowlime hover:text-flowlime">Set up &amp; run</Link> : order.status !== "refunded" && <Link to={`/workflow/${order.workflow_id}`} className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs hover:border-flowlime hover:text-flowlime">Complete payment</Link>}</td></tr>)}</tbody></table></div>}</div><div className="rounded-2xl border border-white/15 bg-[#0e1516]/80 p-5"><h2 className="text-xl font-bold">Quick Actions</h2><p className="mt-1 text-sm text-slate-400">Get started quickly with common actions.</p><div className="mt-4 space-y-2"><QuickAction icon={Workflow} title="My Workflows" subtitle="Connect apps and run your purchased workflows" to="/my-workflows" /><QuickAction icon={Search} title="Browse Workflows" subtitle="Explore ready-to-use workflows" to="/browse" /><QuickAction icon={Grid2X2} title="Explore Categories" subtitle="Find workflows by category" to="/browse" /><QuickAction icon={Package} title="View My Orders" subtitle="Track your purchases and status" to="#orders" /><QuickAction icon={Heart} title="View Favorites" subtitle="See your saved workflows" to="#favorites" /><QuickAction icon={WalletCards} title="Add Wallet Credits" subtitle="Top up your wallet for checkout" to="#wallet" /></div></div></section>
        </main>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, trend, tone, action }) {
  const colors = { lime: "text-flowlime bg-flowlime/15", green: "text-emerald-300 bg-emerald-500/15", rose: "text-rose-300 bg-rose-500/15" };
  return <div className="rounded-2xl border border-white/15 bg-[#101819]/85 p-5 transition hover:border-flowlime/50"><div className="flex items-start justify-between gap-3"><span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${colors[tone]}`}><Icon size={24} /></span>{action && <button className="rounded-lg border border-flowlime/70 px-3 py-2 text-xs font-semibold text-flowlime hover:bg-flowlime hover:text-black">{action}</button>}</div><p className="mt-5 text-sm text-slate-400">{label}</p><p className="mt-1 text-3xl font-black">{value}</p><p className="mt-2 text-xs text-flowlime">↑ {trend}</p></div>;
}

function RecommendationCard({ workflow, owned }) {
  return <article className="rounded-xl border border-white/15 bg-[#101718] p-4 transition hover:-translate-y-1 hover:border-flowlime/60"><div className="flex items-center justify-between"><div className="flex items-center gap-2"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-flowlime/15 text-flowlime"><Zap size={22} /></span><span className="text-slate-500">→</span><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300"><Workflow size={22} /></span></div><Heart size={20} className="text-slate-400" /></div><h3 className="mt-4 truncate text-lg font-bold">{workflow.name}</h3><div className="mt-2 flex flex-wrap gap-2"><span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-slate-300">{workflow.category}</span><span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-slate-300">Automation</span></div><p className="mt-3 min-h-12 text-sm leading-5 text-slate-400">{workflow.description}</p><div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4"><span className="text-xl font-bold text-flowlime">{owned ? "Owned" : `₹${Number(workflow.price).toFixed(2)}`}</span><Link to={`/workflow/${workflow.id}`} className="rounded-lg border border-flowlime/70 px-3 py-2 text-xs font-semibold text-white hover:bg-flowlime hover:text-black">{owned ? "View Details" : "Buy Now"}</Link></div></article>;
}

function QuickAction({ icon: Icon, title, subtitle, to }) {
  return <Link to={to} className="flex items-center gap-3 rounded-xl border border-white/15 bg-white/[.02] px-3 py-3 transition hover:border-flowlime/60 hover:bg-flowlime/5"><span className="text-slate-300"><Icon size={20} /></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{title}</span><span className="block truncate text-xs text-slate-400">{subtitle}</span></span><ChevronRight size={17} className="text-slate-400" /></Link>;
}
