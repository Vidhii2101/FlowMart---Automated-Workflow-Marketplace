import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, Loader2, MailWarning } from "lucide-react";
import api from "../Services/api";
import Navbar from "../Components/Navbar";
import ResendVerification from "../Components/ResendVerification";

const REDIRECT_SECONDS = 3;

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token") || "";
  const [state, setState] = useState(token ? "verifying" : "error");
  const [message, setMessage] = useState(token ? "" : "This verification link is incomplete.");
  const [email, setEmail] = useState("");
  const [countdown, setCountdown] = useState(REDIRECT_SECONDS);
  const started = useRef(false);

  useEffect(() => {
    // React StrictMode runs effects twice in development; verify only once.
    if (!token || started.current) return;
    started.current = true;
    api.post("/auth/verify-email", { token })
      .then((res) => { setEmail(res.data.email); setState("success"); })
      .catch((err) => {
        const detail = err.response?.data?.detail;
        setMessage(detail?.message || "We couldn't verify your email. The link may be invalid.");
        if (detail?.email) setEmail(detail.email);
        setState("error");
      });
  }, [token]);

  useEffect(() => {
    if (state !== "success") return undefined;
    if (countdown <= 0) {
      navigate("/login", { replace: true, state: { verifiedEmail: email } });
      return undefined;
    }
    const id = setTimeout(() => setCountdown((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [state, countdown, email, navigate]);

  return (
    <>
      <Navbar />
      <main className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-flowdark px-4 py-12">
        <div className="w-full max-w-[450px] rounded-2xl border border-flowdark-border bg-flowdark-card p-9 text-center shadow-glow-sm">
          {state === "verifying" && (
            <>
              <Loader2 className="mx-auto h-10 w-10 animate-spin text-flowlime" />
              <h1 className="mt-4 text-xl font-bold text-slate-900">Verifying your email...</h1>
            </>
          )}

          {state === "success" && (
            <>
              <CheckCircle2 className="mx-auto h-12 w-12 text-green-600" />
              <h1 className="mt-4 text-xl font-bold text-slate-900">Email verified</h1>
              <p className="mt-2 text-sm text-flowdark-textSecondary">Your account is active. Taking you to the login page in {countdown}s...</p>
              <Link to="/login" state={{ verifiedEmail: email }} className="mt-6 inline-flex rounded-lg bg-flowlime px-5 py-2.5 text-sm font-bold text-white hover:bg-flowlime-hover">Log in now</Link>
            </>
          )}

          {state === "error" && (
            <>
              <MailWarning className="mx-auto h-12 w-12 text-amber-600" />
              <h1 className="mt-4 text-xl font-bold text-slate-900">Verification failed</h1>
              <p className="mt-2 text-sm text-flowdark-textSecondary">{message}</p>
              <div className="mt-6 text-left">
                <ResendVerification key={email} initialEmail={email} />
              </div>
              <Link to="/login" className="mt-6 inline-block text-sm text-flowlime hover:underline">Back to login</Link>
            </>
          )}
        </div>
      </main>
    </>
  );
}
