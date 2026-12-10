import { Link, useLocation, useNavigate } from "react-router-dom";
import { LogOut, UserRound, Zap } from "lucide-react";

function getStoredUser() {
  const raw = localStorage.getItem("user") || sessionStorage.getItem("user");
  try { return raw ? JSON.parse(raw) : null; } catch { return null; }
}

export default function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const user = getStoredUser();
  // Pages that need a login (Categories is buyer-only) are shown only to users who can open them.
  const links = [
    ["Browse Workflows", "/browse"],
    ...(user?.role === "buyer" ? [["Categories", "/categories"]] : []),
    ["About", "/about"],
    ["Contact", "/contact"],
  ];

  const logout = () => {
    localStorage.clear();
    sessionStorage.clear();
    navigate("/login");
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-flowdark-border bg-flowdark/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link to="/" className="group flex cursor-pointer items-center gap-2 select-none">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-flowlime text-flowdark shadow-glow-sm transition-transform group-hover:scale-105">
            <Zap className="h-5 w-5 fill-flowdark text-flowdark" />
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight text-white group-hover:text-flowlime">FLOW<span className="text-flowlime">MART</span></span>
            <span className="-mt-1 block text-[10px] font-semibold uppercase tracking-widest text-flowdark-muted">Workflows</span>
          </div>
        </Link>

        <nav className="hidden items-center gap-6 text-sm font-medium text-flowdark-textSecondary md:flex">
          {links.map(([label, path]) => (
            <Link key={path} to={path} className={`hover:text-flowlime ${location.pathname === path ? "font-semibold text-flowlime" : ""}`}>{label}</Link>
          ))}
        </nav>

        {user ? (
          <div className="flex items-center gap-3">
            <Link to={user.role === "admin" ? "/admin/dashboard" : "/dashboard"} className="flex items-center gap-2 rounded-lg border border-flowlime/40 bg-flowlime/10 px-3 py-2 text-left hover:border-flowlime">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-flowlime text-sm font-bold text-black"><UserRound size={16} /></span>
              <span className="hidden sm:block"><span className="block text-xs font-semibold text-white">{user.name}</span><span className="block text-[10px] uppercase tracking-wider text-flowlime">{user.role}</span></span>
            </Link>
            <button onClick={logout} className="flex items-center gap-2 rounded-lg border border-flowdark-border px-3 py-2 text-sm font-semibold text-white hover:border-red-400 hover:text-red-300" aria-label="Logout"><LogOut size={16} /><span className="hidden sm:inline">Logout</span></button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <Link to="/login" className={`rounded-lg px-4 py-2 text-sm font-semibold transition-all ${location.pathname === "/login" ? "bg-flowlime text-flowdark shadow-glow-sm" : "border border-flowdark-border text-white hover:border-flowlime/50 hover:text-flowlime"}`}>Login</Link>
            <Link to="/register" className={`rounded-lg px-4 py-2 text-sm font-semibold transition-all ${location.pathname === "/register" ? "bg-flowlime text-flowdark shadow-glow-sm" : "border border-flowdark-border text-white hover:border-flowlime/50 hover:text-flowlime"}`}>Sign Up</Link>
          </div>
        )}
      </div>
    </header>
  );
}
