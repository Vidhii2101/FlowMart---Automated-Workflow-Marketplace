import { useCallback, useEffect, useState } from "react";
import { Mail, MailOpen, Reply } from "lucide-react";
import api from "../Services/api";
import { AdminPage, Pager, SearchBox, StatTile } from "./adminUi";
import { dateTime, useDebounced } from "./adminFormat";

const PAGE_SIZE = 20;
const FILTERS = [["", "All"], ["new", "Unread"], ["read", "Read"]];

export default function Messages() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const query = useDebounced(search);

  const load = useCallback(() => api.get("/admin/contact-messages", { params: { search: query, status, page, page_size: PAGE_SIZE } })
    .then((res) => { setData(res.data); setError(""); })
    .catch((err) => setError(err.response?.data?.detail || "Could not load messages.")), [query, status, page]);

  useEffect(() => { load(); }, [load]);

  const setMessageStatus = async (message, next) => {
    try {
      const { data: updated } = await api.patch(`/admin/contact-messages/${message.id}`, { status: next });
      setSelected((cur) => (cur?.id === updated.id ? updated : cur));
      load();
    } catch (err) {
      setError(err.response?.data?.detail || "Could not update the message.");
    }
  };

  const open = (message) => {
    setSelected(message);
    if (message.status === "new") setMessageStatus(message, "read");
  };

  return (
    <AdminPage title="Messages" description="Messages sent from the Contact page.">
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <StatTile label="Unread" value={data ? data.unread : "—"} />
        <StatTile label={status ? `${FILTERS.find(([v]) => v === status)[1]} messages` : "All messages"} value={data ? data.total : "—"} />
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search name, email, topic or message..." />
        <div className="flex gap-2">
          {FILTERS.map(([value, label]) => (
            <button
              key={value || "all"}
              type="button"
              onClick={() => { setStatus(value); setPage(1); }}
              className={`rounded-lg border px-3.5 py-2 text-sm font-medium transition ${status === value ? "border-flowlime bg-flowlime/10 text-flowlime" : "border-flowdark-border bg-white text-flowdark-textSecondary hover:border-flowlime/60"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="mt-4 text-sm text-red-600">{error}</p>}

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <div className="overflow-hidden rounded-2xl border border-flowdark-border bg-white">
          {!data ? <p className="p-6 text-sm text-flowdark-textSecondary">Loading messages...</p> : data.items.length === 0 ? (
            <p className="p-6 text-sm text-flowdark-textSecondary">{query || status ? "No messages match these filters." : "No messages yet."}</p>
          ) : (
            <>
              <ul>
                {data.items.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => open(m)}
                      className={`flex w-full gap-3 border-b border-flowdark-border px-4 py-3 text-left transition hover:bg-flowdark-cardHover ${selected?.id === m.id ? "bg-flowlime/5" : ""}`}
                    >
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${m.status === "new" ? "bg-flowlime" : "bg-transparent"}`} aria-label={m.status === "new" ? "Unread" : undefined} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className={`truncate text-sm ${m.status === "new" ? "font-semibold text-slate-900" : "text-slate-700"}`}>{m.name}</span>
                          <span className="shrink-0 text-xs text-flowdark-muted">{new Date(m.created_at).toLocaleDateString()}</span>
                        </span>
                        <span className={`block truncate text-sm ${m.status === "new" ? "font-medium text-slate-900" : "text-slate-600"}`}>{m.subject}</span>
                        <span className="block truncate text-xs text-flowdark-muted">{m.message}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <Pager page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />
            </>
          )}
        </div>

        <div className="rounded-2xl border border-flowdark-border bg-white p-6">
          {!selected ? (
            <div className="flex h-full min-h-48 flex-col items-center justify-center text-center text-flowdark-textSecondary">
              <Mail className="h-8 w-8 text-flowdark-muted" />
              <p className="mt-3 text-sm">Select a message to read it.</p>
            </div>
          ) : (
            <article>
              <p className="text-xs font-semibold uppercase tracking-wider text-flowlime">{selected.subject}</p>
              <h2 className="mt-2 text-xl font-bold text-slate-900">{selected.name}</h2>
              <p className="text-sm text-flowdark-textSecondary">
                {selected.email} · {dateTime(selected.created_at)}
                {selected.user_id ? <span className="ml-2 rounded-full border border-flowdark-border px-2 py-0.5 text-xs">Registered user #{selected.user_id}</span> : null}
              </p>
              <p className="mt-6 whitespace-pre-wrap text-sm leading-6 text-slate-800">{selected.message}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a
                  href={`mailto:${selected.email}?subject=${encodeURIComponent(`Re: ${selected.subject}`)}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-flowlime px-4 py-2.5 text-sm font-semibold text-white hover:bg-flowlime-hover"
                >
                  <Reply className="h-4 w-4" /> Reply by email
                </a>
                <button
                  type="button"
                  onClick={() => setMessageStatus(selected, selected.status === "new" ? "read" : "new")}
                  className="inline-flex items-center gap-2 rounded-xl border border-flowdark-border px-4 py-2.5 text-sm font-semibold text-slate-900 hover:border-flowlime hover:text-flowlime"
                >
                  {selected.status === "new" ? <><MailOpen className="h-4 w-4" /> Mark as read</> : <><Mail className="h-4 w-4" /> Mark as unread</>}
                </button>
              </div>
            </article>
          )}
        </div>
      </div>
    </AdminPage>
  );
}
