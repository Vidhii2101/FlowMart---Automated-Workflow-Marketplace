import { useEffect, useRef, useState } from "react";
import { Loader2, ShieldCheck, X } from "lucide-react";
import api from "../Services/api";

const LENGTH = 6;

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * Enter the 6-digit login code. `challenge` is the /auth/login response.
 * Calls onVerified with the /auth/login/verify-otp response (token + user).
 */
export default function OtpModal({ challenge, onVerified, onClose }) {
  const [current, setCurrent] = useState(challenge);
  const [digits, setDigits] = useState(Array(LENGTH).fill(""));
  const [resendIn, setResendIn] = useState(challenge.resend_in);
  const [expiresIn, setExpiresIn] = useState(challenge.expires_in);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const inputs = useRef([]);

  useEffect(() => { inputs.current[0]?.focus(); }, []);

  // One ticking clock drives both the resend countdown and the code expiry.
  useEffect(() => {
    const id = setInterval(() => {
      setResendIn((n) => Math.max(0, n - 1));
      setExpiresIn((n) => Math.max(0, n - 1));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const code = digits.join("");

  const submit = async (value = code) => {
    if (value.length !== LENGTH || busy) return;
    setBusy("verify");
    setError("");
    try {
      const { data } = await api.post("/auth/login/verify-otp", { challenge_id: current.challenge_id, otp: value });
      onVerified(data);
    } catch (err) {
      const detail = err.response?.data?.detail;
      if (detail?.code === "login_expired") {
        onClose(detail.message);
        return;
      }
      setError(detail?.message || "Could not verify the code.");
      setDigits(Array(LENGTH).fill(""));
      inputs.current[0]?.focus();
    } finally {
      setBusy("");
    }
  };

  const resend = async () => {
    setBusy("resend");
    setError("");
    setNote("");
    try {
      const { data } = await api.post("/auth/login/resend-otp", { challenge_id: current.challenge_id });
      setCurrent(data);
      setResendIn(data.resend_in);
      setExpiresIn(data.expires_in);
      setDigits(Array(LENGTH).fill(""));
      setNote(`New code sent to ${data.email}. The previous code no longer works.`);
      inputs.current[0]?.focus();
    } catch (err) {
      const detail = err.response?.data?.detail;
      if (detail?.code === "login_expired") { onClose(detail.message); return; }
      if (detail?.resend_in) setResendIn(detail.resend_in);
      setError(detail?.message || (typeof detail === "string" ? detail : "Could not send a new code."));
    } finally {
      setBusy("");
    }
  };

  const setDigit = (index, value) => {
    const clean = value.replace(/\D/g, "");
    if (clean.length > 1) {  // pasted or autofilled the whole code
      const next = clean.slice(0, LENGTH).split("");
      const filled = [...next, ...Array(LENGTH - next.length).fill("")];
      setDigits(filled);
      inputs.current[Math.min(next.length, LENGTH - 1)]?.focus();
      if (next.length === LENGTH) submit(next.join(""));
      return;
    }
    const next = [...digits];
    next[index] = clean;
    setDigits(next);
    if (clean && index < LENGTH - 1) inputs.current[index + 1]?.focus();
    if (clean && next.every(Boolean)) submit(next.join(""));
  };

  const onKeyDown = (index, e) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) inputs.current[index - 1]?.focus();
    if (e.key === "ArrowLeft" && index > 0) inputs.current[index - 1]?.focus();
    if (e.key === "ArrowRight" && index < LENGTH - 1) inputs.current[index + 1]?.focus();
    if (e.key === "Enter") submit();
  };

  const expired = expiresIn <= 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4" role="dialog" aria-modal="true" aria-labelledby="otp-title">
      <div className="relative w-full max-w-[420px] rounded-2xl border border-flowdark-border bg-white p-8 shadow-2xl">
        <button type="button" onClick={() => onClose()} className="absolute right-4 top-4 rounded-lg p-1 text-flowdark-muted hover:bg-flowdark-surface" aria-label="Cancel login"><X className="h-5 w-5" /></button>

        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-flowlime/30 bg-flowlime/10">
          <ShieldCheck className="h-6 w-6 text-flowlime" />
        </div>
        <h2 id="otp-title" className="mt-4 text-center text-xl font-bold text-slate-900">Enter your login code</h2>
        <p className="mt-2 text-center text-xs text-flowdark-textSecondary">We sent a 6-digit code to <span className="font-semibold text-slate-900">{current.email}</span></p>

        <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="mt-6">
          <div className="flex justify-center gap-2">
            {digits.map((d, i) => (
              <input
                key={i}
                ref={(el) => { inputs.current[i] = el; }}
                value={d}
                onChange={(e) => setDigit(i, e.target.value)}
                onKeyDown={(e) => onKeyDown(i, e)}
                onFocus={(e) => e.target.select()}
                inputMode="numeric"
                autoComplete={i === 0 ? "one-time-code" : "off"}
                maxLength={LENGTH}
                disabled={busy === "verify" || expired}
                aria-label={`Digit ${i + 1}`}
                className="h-12 w-11 rounded-lg border border-flowdark-border text-center text-lg font-bold text-slate-900 outline-none focus:border-flowlime focus:ring-2 focus:ring-flowlime/20 disabled:bg-flowdark-surface"
              />
            ))}
          </div>

          <p className={`mt-3 text-center text-[11px] ${expired ? "text-red-600" : "text-flowdark-muted"}`}>
            {expired ? "This code has expired. Request a new one below." : `Code expires in ${formatTime(expiresIn)}`}
          </p>

          {error && <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-center text-xs text-red-600">{error}</p>}
          {note && !error && <p className="mt-3 text-center text-xs text-green-700">{note}</p>}

          <button
            type="submit"
            disabled={code.length !== LENGTH || !!busy || expired}
            className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-flowlime text-sm font-bold text-white hover:bg-flowlime-hover disabled:opacity-50"
          >
            {busy === "verify" ? <><Loader2 className="h-4 w-4 animate-spin" /> Verifying...</> : "Verify and log in"}
          </button>
        </form>

        <div className="mt-4 text-center text-xs text-flowdark-textSecondary">
          {resendIn > 0 ? (
            <span>Didn't get it? Resend code in <span className="font-semibold text-slate-900">{resendIn}s</span></span>
          ) : (
            <button type="button" onClick={resend} disabled={!!busy} className="font-semibold text-flowlime hover:underline disabled:opacity-50">
              {busy === "resend" ? "Sending..." : "Resend code"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
