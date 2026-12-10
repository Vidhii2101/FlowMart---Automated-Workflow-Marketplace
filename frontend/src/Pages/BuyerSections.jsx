import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, Heart, Package, Plus, Save, WalletCards } from "lucide-react";
import api from "../Services/api";
import { isOwned, ORDER_STATUS_STYLES } from "../Services/razorpay";
import BuyerPageLayout, { Panel } from "../Components/BuyerPageLayout";

export function CategoriesPage() {
  const [workflows, setWorkflows] = useState([]);
  useEffect(() => { api.get("/workflows/").then((response) => setWorkflows(response.data)).catch(() => {}); }, []);
  const categories = useMemo(() => [...new Set(workflows.map((item) => item.category).filter(Boolean))], [workflows]);
  return <BuyerPageLayout title="Categories" description="Explore automation workflows by category."><div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{categories.map((category) => <Link key={category} to={`/browse?category=${encodeURIComponent(category)}`} className="group rounded-2xl border border-white/15 bg-[#101819] p-6 hover:border-flowlime/60"><span className="flex h-12 w-12 items-center justify-center rounded-xl bg-flowlime/15 text-flowlime"><Package /></span><h2 className="mt-5 text-xl font-bold group-hover:text-flowlime">{category}</h2><p className="mt-2 text-sm text-slate-400">{workflows.filter((item) => item.category === category).length} workflows available</p><ArrowRight className="mt-5 text-flowlime" /></Link>)}</div>{!categories.length && <Panel className="mt-8 text-center text-slate-400">No categories available yet. <Link to="/browse" className="text-flowlime">Browse workflows</Link></Panel>}</BuyerPageLayout>;
}

export function OrdersPage() {
  const [orders, setOrders] = useState([]);
  useEffect(() => { api.get("/orders/me").then((response) => setOrders(response.data)).catch(() => {}); }, []);
  return <BuyerPageLayout title="My Orders" description="Track your workflow purchases and access your automation library."><Panel className="mt-8 overflow-hidden p-0"><div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-white/[.03] text-xs uppercase tracking-wider text-slate-400"><tr><th className="px-5 py-4">Order ID</th><th className="px-5 py-4">Workflow</th><th className="px-5 py-4">Date</th><th className="px-5 py-4">Amount</th><th className="px-5 py-4">Status</th><th className="px-5 py-4" /></tr></thead><tbody>{orders.map((order) => <tr key={order.id} className="border-t border-white/10"><td className="px-5 py-4 text-slate-400">#ORD{String(order.id).padStart(4, "0")}</td><td className="px-5 py-4 font-semibold">{order.workflow_name}</td><td className="px-5 py-4 text-slate-400">{new Date(order.created_at).toLocaleDateString()}</td><td className="px-5 py-4 text-flowlime">₹{Number(order.amount).toFixed(2)}</td><td className="px-5 py-4"><span className={`rounded-full border px-3 py-1 text-xs capitalize ${ORDER_STATUS_STYLES[order.status] || ORDER_STATUS_STYLES.pending}`}>{order.status}</span></td><td className="px-5 py-4">{isOwned(order) ? <Link to={`/my-workflows/${order.workflow_id}`} className="text-xs text-flowlime hover:underline">Set up &amp; run</Link> : order.status !== "refunded" && <Link to={`/workflow/${order.workflow_id}`} className="text-xs text-flowlime hover:underline">Complete payment</Link>}</td></tr>)}</tbody></table></div>{!orders.length && <p className="p-8 text-center text-slate-400">You have no orders yet.</p>}</Panel></BuyerPageLayout>;
}

export function FavoritesPage() {
  const [favorites] = useState(() => { try { return JSON.parse(localStorage.getItem("flowmart_favorites") || "[]"); } catch { return []; } });
  return <BuyerPageLayout title="Favorites" description="Keep your favorite workflows close at hand."><Panel className="mt-8 text-center"><Heart className="mx-auto h-12 w-12 text-rose-300" /><h2 className="mt-4 text-xl font-bold">{favorites.length ? `${favorites.length} saved workflows` : "No favorites yet"}</h2><p className="mx-auto mt-2 max-w-md text-sm text-slate-400">Save workflows while browsing to build your personal automation shortlist.</p><Link to="/browse" className="mt-6 inline-flex items-center gap-2 rounded-lg bg-flowlime px-4 py-3 text-sm font-bold text-black">Browse Workflows <ArrowRight size={17} /></Link></Panel></BuyerPageLayout>;
}

export function WalletPage() {
  const [credits, setCredits] = useState(() => Number(localStorage.getItem("flowmart_wallet") || 0));
  const addCredits = () => { const next = credits + 25; setCredits(next); localStorage.setItem("flowmart_wallet", String(next)); };
  return <BuyerPageLayout title="Wallet" description="Manage your demo wallet credits for faster checkout."><div className="mt-8 grid gap-5 md:grid-cols-2"><Panel><WalletCards className="text-flowlime" /><p className="mt-6 text-sm text-slate-400">Available credits</p><p className="mt-1 text-4xl font-black text-flowlime">₹{credits.toFixed(2)}</p><button onClick={addCredits} className="mt-6 inline-flex items-center gap-2 rounded-lg bg-flowlime px-4 py-3 text-sm font-bold text-black"><Plus size={17} /> Add ₹25 demo credits</button></Panel><Panel><h2 className="text-xl font-bold">How wallet credits work</h2><ul className="mt-5 space-y-4 text-sm text-slate-300"><li><CheckCircle2 className="mr-2 inline text-flowlime" size={17} />Use credits for faster workflow checkout.</li><li><CheckCircle2 className="mr-2 inline text-flowlime" size={17} />Demo credits are stored locally in this browser.</li><li><CheckCircle2 className="mr-2 inline text-flowlime" size={17} />Real payments can be connected later.</li></ul></Panel></div></BuyerPageLayout>;
}

export function ProfilePage() {
  const [form, setForm] = useState({ name: "", email: "" });
  const [message, setMessage] = useState("");
  useEffect(() => { api.get("/users/me").then((response) => setForm({ name: response.data.name, email: response.data.email })).catch(() => {}); }, []);
  const save = async (event) => { event.preventDefault(); const response = await api.patch("/users/me", form); setForm({ name: response.data.name, email: response.data.email }); localStorage.setItem("user", JSON.stringify(response.data)); sessionStorage.setItem("user", JSON.stringify(response.data)); setMessage("Profile updated successfully."); };
  return <BuyerPageLayout title="Profile" description="Manage your FlowMart account details."><Panel className="mt-8 max-w-2xl"><div className="flex h-16 w-16 items-center justify-center rounded-full border border-flowlime/60 bg-flowlime/10 text-xl font-bold text-flowlime">{form.name ? form.name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase() : "U"}</div><form onSubmit={save} className="mt-6 space-y-4"><label className="block text-sm text-slate-300">Full name<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required className="mt-2 w-full rounded-lg border border-white/15 bg-black px-4 py-3 text-white outline-none focus:border-flowlime" /></label><label className="block text-sm text-slate-300">Email<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required className="mt-2 w-full rounded-lg border border-white/15 bg-black px-4 py-3 text-white outline-none focus:border-flowlime" /></label><button className="inline-flex items-center gap-2 rounded-lg bg-flowlime px-4 py-3 text-sm font-bold text-black"><Save size={17} /> Save Changes</button>{message && <p className="text-sm text-flowlime">{message}</p>}</form></Panel></BuyerPageLayout>;
}
