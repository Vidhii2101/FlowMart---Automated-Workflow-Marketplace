import { ArrowLeft, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Link } from "react-router-dom";
import Navbar from "../Components/Navbar";

export function AdminPage({ title, description, children }) {
  return (
    <div className="min-h-screen bg-flowdark-surface text-flowdark-text">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <Link to="/admin/dashboard" className="inline-flex items-center gap-2 text-sm text-flowdark-textSecondary hover:text-flowlime">
          <ArrowLeft className="h-4 w-4" /> Back to dashboard
        </Link>
        <h1 className="mt-4 text-3xl font-bold text-slate-900">{title}</h1>
        <p className="mt-1 text-sm text-flowdark-textSecondary">{description}</p>
        {children}
      </main>
    </div>
  );
}

export function StatTile({ label, value }) {
  return (
    <div className="rounded-2xl border border-flowdark-border bg-white p-5">
      <p className="text-xs font-semibold uppercase tracking-wider text-flowdark-muted">{label}</p>
      <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder }) {
  return (
    <div className="flex flex-1 items-center rounded-xl border border-flowdark-border bg-white px-3 focus-within:border-flowlime">
      <Search className="h-4 w-4 text-flowdark-muted" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-transparent px-3 py-2.5 text-sm text-slate-900 outline-none placeholder:text-flowdark-muted"
      />
    </div>
  );
}

export function Pager({ page, pageSize, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between border-t border-flowdark-border px-5 py-3 text-sm text-flowdark-textSecondary">
      <span>{from}–{to} of {total}</span>
      <div className="flex items-center gap-2">
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className="rounded-lg border border-flowdark-border p-1.5 hover:border-flowlime disabled:opacity-40" aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></button>
        <span>Page {page} of {pages}</span>
        <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} className="rounded-lg border border-flowdark-border p-1.5 hover:border-flowlime disabled:opacity-40" aria-label="Next page"><ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  );
}
