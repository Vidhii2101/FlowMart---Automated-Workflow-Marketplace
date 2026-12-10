import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, KeyRound, Mail, MailCheck } from "lucide-react";
import { Link } from "react-router-dom";
import Navbar from "../Components/Navbar";
import api from "../Services/api";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const id = setTimeout(() => setWait((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const sendLink = async (address) => {
    setError("");
    setSending(true);
    try {
      const { data } = await api.post("/auth/forgot-password", { email: address });
      setSentTo(address);
      setWait(data.resend_in || 60);
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(Array.isArray(detail) ? "Enter a valid email address." : detail || "Could not send the reset link. Try again.");
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!email.trim()) {
      setError("Please enter your email address.");
      return;
    }
    sendLink(email.trim());
  };

  return (
    <div className="min-h-screen bg-flowdark text-flowdark-text">
      <Navbar />

      <main className="min-h-[calc(100vh-64px)] flex items-center justify-center px-4 py-12 relative overflow-hidden">
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[350px] rounded-full bg-flowlime/10 blur-[120px] pointer-events-none" />

        <div className="relative w-full max-w-[520px]">
          <div className="bg-flowdark-card border border-flowdark-border rounded-2xl p-9 shadow-glow-sm flow-glow-hover">
            <div className="flex justify-center mb-4">
              <div className="w-12 h-12 rounded-xl border border-flowlime/30 bg-flowlime/10 flex items-center justify-center flow-icon">
                {sentTo ? <MailCheck className="w-6 h-6 text-flowlime" /> : <KeyRound className="w-6 h-6 text-flowlime" />}
              </div>
            </div>

            {sentTo ? (
              <>
                <div className="text-center">
                  <h1 className="text-2xl font-bold text-white">Check your email</h1>
                  <p className="mt-2 text-xs text-flowdark-textSecondary leading-relaxed max-w-sm mx-auto">
                    If an account exists for <span className="font-semibold text-slate-900">{sentTo}</span>, we've sent a link to
                    reset your password. The link works once and expires in 30 minutes.
                  </p>
                </div>

                <div className="mt-6 rounded-xl border border-flowdark-border bg-flowdark-surface p-4 text-xs text-flowdark-textSecondary">
                  <p className="font-semibold text-slate-700">Didn't get it?</p>
                  <p className="mt-1">Check your spam folder, or send a new link. Only the newest link works.</p>
                  <button
                    type="button"
                    onClick={() => sendLink(sentTo)}
                    disabled={sending || wait > 0}
                    className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-flowlime/60 text-xs font-semibold text-flowlime hover:bg-flowlime/10 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    {sending ? "Sending..." : wait > 0 ? `Resend in ${wait}s` : "Resend link"}
                  </button>
                  <button type="button" onClick={() => { setSentTo(""); setWait(0); }} className="mt-3 w-full text-center text-xs text-flowlime hover:underline">
                    Use a different email
                  </button>
                </div>

                {error && <p className="mt-4 text-center text-xs text-red-500">{error}</p>}
              </>
            ) : (
              <>
                <div className="text-center mb-7">
                  <h1 className="text-2xl font-bold text-white">Forgot Password?</h1>
                  <p className="mt-2 text-xs text-flowdark-textSecondary leading-relaxed max-w-sm mx-auto">
                    Enter the email you signed up with and we'll send you a link to choose a new password.
                  </p>
                </div>

                {error && (
                  <div className="mb-5 px-4 py-3 rounded-lg border border-red-500/30 bg-red-500/10 text-xs text-red-400">{error}</div>
                )}

                <form onSubmit={handleSubmit}>
                  <div className="mb-5">
                    <label htmlFor="forgot-email" className="block text-xs font-semibold text-flowdark-text mb-2">Email Address</label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-flowdark-muted" />
                      <input
                        id="forgot-email"
                        type="email"
                        autoComplete="email"
                        placeholder="Enter your email address"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full h-11 bg-black border border-flowdark-border rounded-lg pl-10 pr-3 text-sm text-white placeholder:text-flowdark-muted outline-none focus:border-flowlime/60 focus:ring-1 focus:ring-flowlime/30 transition-all"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={sending}
                    className="w-full h-11 bg-flowlime hover:bg-flowlime-hover disabled:opacity-60 text-flowdark rounded-lg text-sm font-bold flex items-center justify-center gap-2 flow-button"
                  >
                    {sending ? "Sending..." : "Send Reset Link"}
                    {!sending && <ArrowRight className="w-4 h-4" />}
                  </button>
                </form>
              </>
            )}

            <div className="mt-6 text-center">
              <Link to="/login" className="inline-flex items-center gap-2 text-xs text-flowdark-textSecondary hover:text-flowlime transition-colors">
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Login
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
