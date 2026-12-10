import { Link, useLocation, useNavigate } from "react-router-dom";
import { Bell, Grid2X2, Heart, LayoutDashboard, LogOut, Menu, Package, Search, Settings, UserRound, WalletCards, Workflow, X, Zap } from "lucide-react";
import { useState } from "react";

function currentUser() {
  const raw = localStorage.getItem("user") || sessionStorage.getItem("user");
  try { return raw ? JSON.parse(raw) : null; } catch { return null; }
}

export default function BuyerPageLayout({ title, description, children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const user = currentUser();
  const initials = user?.name ? user.name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase() : "U";
  const items = [
    ["Dashboard", LayoutDashboard, "/dashboard"],
    ["My Workflows", Workflow, "/my-workflows"],
    ["Browse Workflows", Search, "/browse"],
    ["Categories", Grid2X2, "/categories"],
    ["My Orders", Package, "/orders"],
    ["Favorites", Heart, "/favorites"],
    ["Wallet", WalletCards, "/wallet"],
    ["Profile", UserRound, "/profile"],
  ];
  const logout = () => { localStorage.clear(); sessionStorage.clear(); navigate("/login"); };

  return <div className="min-h-screen bg-slate-50 text-slate-900">
    <aside className={`fixed inset-y-0 left-0 z-50 w-64 border-r border-slate-200 bg-white/95 px-4 py-5 backdrop-blur-xl transition-transform lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between px-3"><Link to="/dashboard" className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-flowlime text-black"><Zap className="h-6 w-6 fill-current" /></span><span><span className="block text-xl font-black">FLOW<span className="text-flowlime">MART</span></span><span className="block text-[10px] uppercase tracking-[.28em] text-slate-400">User portal</span></span></Link><button onClick={() => setOpen(false)} className="lg:hidden"><X size={20} /></button></div>
        <nav className="mt-10 space-y-2">{items.map(([label, Icon, path]) => { const active = location.pathname === path || (path !== "/dashboard" && location.pathname.startsWith(path + "/")); return <Link key={label} to={path} onClick={() => setOpen(false)} className={`flex items-center gap-4 rounded-xl px-4 py-3 text-sm transition ${active ? "border border-flowlime/70 bg-flowlime/15 font-semibold" : "text-slate-300 hover:bg-white/5 hover:text-flowlime"}`}><Icon size={20} className={active ? "text-flowlime" : ""} />{label}</Link>; })}<button onClick={logout} className="flex w-full items-center gap-4 rounded-xl px-4 py-3 text-left text-sm text-slate-300 hover:bg-red-500/10 hover:text-red-300"><LogOut size={20} />Logout</button></nav>
        <div className="mt-auto rounded-2xl border border-flowlime/30 bg-flowlime/10 p-5"><Zap className="text-flowlime" /><h3 className="mt-3 font-bold text-flowlime">Go Pro</h3><p className="mt-2 text-xs leading-5 text-slate-300">Unlock exclusive workflows and early access to new templates.</p><button className="mt-4 w-full rounded-lg bg-flowlime px-3 py-2 text-xs font-bold text-black">Upgrade Now</button></div>
      </div>
    </aside>
    <div className="min-h-screen lg:pl-64">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#091010]/90 backdrop-blur-xl"><div className="flex h-[78px] items-center gap-4 px-5 sm:px-8"><button onClick={() => setOpen(true)} className="lg:hidden"><Menu /></button><Link to="/dashboard" className="text-lg font-black lg:hidden">FLOW<span className="text-flowlime">MART</span></Link><div className="hidden flex-1 lg:block" /><button className="relative text-slate-300"><Bell /><span className="absolute right-0 top-0 h-2 w-2 rounded-full bg-red-400" /></button><div className="flex items-center gap-3 border-l border-white/10 pl-4"><div className="flex h-10 w-10 items-center justify-center rounded-full border border-flowlime/60 bg-flowlime/10 font-semibold text-flowlime">{initials}</div><div className="hidden sm:block"><p className="text-sm font-semibold">{user?.name || "FlowMart User"}</p><p className="text-xs text-slate-400">{user?.email || "user@example.com"}</p></div><Settings size={17} className="text-slate-400" /></div></div></header>
      <main className="relative mx-auto max-w-7xl px-5 py-8 sm:px-8"><div className="pointer-events-none fixed right-0 top-0 h-96 w-96 rounded-full bg-flowlime/10 blur-[120px]" /><div className="relative"><p className="text-xs font-bold uppercase tracking-[.18em] text-flowlime">User portal</p><h1 className="mt-3 text-4xl font-black tracking-tight">{title}</h1><p className="mt-3 text-slate-400">{description}</p>{children}</div></main>
    </div>
  </div>;
}

export function Panel({ children, className = "" }) { return <div className={`rounded-2xl border border-slate-200 bg-white/85 p-5 shadow-xl ${className}`}>{children}</div>; }
