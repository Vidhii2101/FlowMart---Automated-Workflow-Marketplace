import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, LockKeyhole, MailWarning } from "lucide-react";
import api from "../Services/api";
import Navbar from "../Components/Navbar";

const MIN_LENGTH = 8;

function PasswordInput({ id, label, value, onChange, show, onToggle, autoComplete }) {
  return (
    <div className="mb-4">
      <label htmlFor={id} className="block text-xs font-semibold text-flowdark-text mb-2">{label}</label>
      <div className="relative">
        <LockKeyhole className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-flowdark-muted" />
        <input
          id={id}
          type={show ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full h-11 bg-black border border-flowdark-border rounded-lg pl-10 pr-10 text-sm text-white outline-none focus:border-flowlime/60 focus:ring-1 focus:ring-flowlime/30"
        />
        <button type="button" onClick={onToggle} className="absolute right-3 top-1/2 -translate-y-1/2 text-flowdark-muted hover:text-flowlime" aria-label={show ? "Hide password" : "Show password"}>
          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token") || "";
  const [state, setState] = useState(token ? "checking" : "invalid");
  const [linkError, setLinkError] = useState(token ? "" : "This reset link is incomplete. Request a new one.");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    api.post("/auth/reset-password/check", { token })
      .then((res) => { setEmail(res.data.email); setState("form"); })
      .catch((err) => {
        setLinkError(err.response?.data?.detail?.message || "This reset link is invalid. Request a new one.");
        setState("invalid");
      });
  }, [token]);

  const tooShort = password.length > 0 && password.length < MIN_LENGTH;
  const mismatch = confirm.length > 0 && confirm !== password;
  const canSubmit = password.length >= MIN_LENGTH && confirm === password && !saving;

  const submit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    setError("");
    try {
      await api.post("/auth/reset-password", { token, password });
      setState("done");
      setTimeout(() => navigate("/login", { replace: true, state: { passwordChanged: true } }), 2500);
    } catch (err) {
      const detail = err.response?.data?.detail;
      if (detail?.code) {  // link expired or used meanwhile
        setLinkError(detail.message);
        setState("invalid");
      } else {
        setError(Array.isArray(detail) ? detail.map((d) => d.msg).join(", ") : detail || "Could not change your password. Try again.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-flowdark text-flowdark-text">
      <Navbar />
      <main className="min-h-[calc(100vh-64px)] flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-[480px] bg-flowdark-card border border-flowdark-border rounded-2xl p-9 shadow-glow-sm">
          {state === "checking" && (
            <div className="text-center">
              <Loader2 className="mx-auto h-10 w-10 animate-spin text-flowlime" />
              <p className="mt-4 text-sm text-flowdark-textSecondary">Checking your reset link...</p>
            </div>
          )}

          {state === "invalid" && (
            <div className="text-center">
              <MailWarning className="mx-auto h-12 w-12 text-amber-600" />
              <h1 className="mt-4 text-xl font-bold text-slate-900">Link not valid</h1>
              <p className="mt-2 text-sm text-flowdark-textSecondary">{linkError}</p>
              <Link to="/forgot-password" className="mt-6 inline-flex items-center gap-2 rounded-lg bg-flowlime px-5 py-2.5 text-sm font-bold text-white hover:bg-flowlime-hover">
                Request a new link <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}

          {state === "done" && (
            <div className="text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-green-600" />
              <h1 className="mt-4 text-xl font-bold text-slate-900">Password changed</h1>
              <p className="mt-2 text-sm text-flowdark-textSecondary">Taking you to the login page...</p>
              <Link to="/login" state={{ passwordChanged: true }} className="mt-6 inline-flex rounded-lg bg-flowlime px-5 py-2.5 text-sm font-bold text-white hover:bg-flowlime-hover">Log in now</Link>
            </div>
          )}

          {state === "form" && (
            <>
              <div className="flex justify-center mb-4">
                <div className="w-12 h-12 rounded-xl border border-flowlime/30 bg-flowlime/10 flex items-center justify-center">
                  <KeyRound className="w-6 h-6 text-flowlime" />
                </div>
              </div>
              <div className="text-center mb-6">
                <h1 className="text-2xl font-bold text-white">Choose a new password</h1>
                <p className="mt-2 text-xs text-flowdark-textSecondary">For {email}</p>
              </div>

              {error && <div className="mb-4 px-4 py-3 rounded-lg border border-red-500/30 bg-red-500/10 text-xs text-red-400">{error}</div>}

              <form onSubmit={submit}>
                <PasswordInput id="new-password" label="New password" value={password} onChange={setPassword} show={show} onToggle={() => setShow(!show)} autoComplete="new-password" />
                <PasswordInput id="confirm-password" label="Confirm new password" value={confirm} onChange={setConfirm} show={show} onToggle={() => setShow(!show)} autoComplete="new-password" />
                <ul className="mb-5 space-y-1 text-[11px]">
                  <li className={password.length >= MIN_LENGTH ? "text-green-700" : tooShort ? "text-red-500" : "text-flowdark-muted"}>
                    {password.length >= MIN_LENGTH ? "✓" : "•"} At least {MIN_LENGTH} characters
                  </li>
                  <li className={confirm && !mismatch ? "text-green-700" : mismatch ? "text-red-500" : "text-flowdark-muted"}>
                    {confirm && !mismatch ? "✓" : "•"} Both passwords match
                  </li>
                </ul>
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="w-full h-11 bg-flowlime hover:bg-flowlime-hover disabled:opacity-50 text-flowdark rounded-lg text-sm font-bold flex items-center justify-center gap-2"
                >
                  {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving...</> : "Change password"}
                </button>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
