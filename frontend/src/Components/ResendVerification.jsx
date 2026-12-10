import { useEffect, useState } from "react";
import { Mail } from "lucide-react";
import api from "../Services/api";

/** "Didn't get the email?" box: sends a new verification link, with a cooldown. */
export default function ResendVerification({ initialEmail = "", lockEmail = false, startCooldown = 0 }) {
  const [email, setEmail] = useState(initialEmail);
  const [wait, setWait] = useState(startCooldown);
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (wait <= 0) return undefined;
    const id = setTimeout(() => setWait((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const resend = async () => {
    if (!email) return;
    setSending(true);
    setNote("");
    try {
      const { data } = await api.post("/auth/resend-verification", { email });
      setNote(data.message);
      setWait(data.resend_in || 60);
    } catch (err) {
      setNote(err.response?.data?.detail?.[0]?.msg || "Could not send the email. Check the address and try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-xl border border-flowdark-border bg-flowdark-surface p-4">
      <p className="text-xs font-semibold text-slate-700">Didn't get the email?</p>
      <p className="mt-1 text-[11px] text-flowdark-muted">Check your spam folder, or send a new link. Only the newest link works.</p>
      <div className="mt-3 flex gap-2">
        {!lockEmail && (
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="h-9 min-w-0 flex-1 rounded-lg border border-flowdark-border bg-white px-3 text-xs text-slate-900 outline-none focus:border-flowlime"
          />
        )}
        <button
          type="button"
          onClick={resend}
          disabled={sending || wait > 0 || !email}
          className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-flowlime/60 px-3 text-xs font-semibold text-flowlime hover:bg-flowlime/10 disabled:cursor-not-allowed disabled:opacity-50 ${lockEmail ? "w-full" : ""}`}
        >
          <Mail className="h-3.5 w-3.5" />
          {sending ? "Sending..." : wait > 0 ? `Resend in ${wait}s` : "Resend email"}
        </button>
      </div>
      {note && <p className="mt-2 text-[11px] text-flowdark-textSecondary">{note}</p>}
    </div>
  );
}
