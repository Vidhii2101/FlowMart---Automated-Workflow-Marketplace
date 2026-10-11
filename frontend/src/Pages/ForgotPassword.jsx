import { useState } from "react";
import { ArrowLeft, ArrowRight, Mail, KeyRound } from "lucide-react";
import { Link } from "react-router-dom";
import Navbar from "../Components/Navbar";
import api from "../Services/api";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSubmitted(false);

    if (!email.trim()) {
      setError("Please enter your email address.");
      return;
    }

    try {
      const response = await api.post("/auth/forgot-password", { email });
      setResetToken(response.data.demo_token || "");
      setSubmitted(true);
    } catch (err) {
      setError(err.response?.data?.detail || "Unable to create reset request.");
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    try {
      await api.post("/auth/reset-password", { token: resetToken, password: newPassword });
      setSubmitted(true);
      setResetToken("");
      setNewPassword("");
    } catch (err) {
      setError(err.response?.data?.detail || "Unable to reset password.");
    }
  };

  return (
    <div className="min-h-screen bg-flowdark text-flowdark-text">
      <Navbar />

      <main className="min-h-[calc(100vh-64px)] flex items-center justify-center px-4 py-12 relative overflow-hidden">

        {/* Background Lime Glow */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[350px] rounded-full bg-flowlime/10 blur-[120px] pointer-events-none" />

        <div className="relative w-full max-w-[520px]">

          {/* Card */}
          <div className="bg-flowdark-card border border-flowdark-border rounded-2xl p-9 shadow-glow-sm flow-glow-hover">

            {/* Icon */}
            <div className="flex justify-center mb-4">
              <div className="w-12 h-12 rounded-xl border border-flowlime/30 bg-flowlime/10 flex items-center justify-center flow-icon">
                <KeyRound className="w-6 h-6 text-flowlime" />
              </div>
            </div>

            {/* Heading */}
            <div className="text-center mb-7">
              <h1 className="text-2xl font-bold text-white">
                Forgot Password?
              </h1>

              <p className="mt-2 text-xs text-flowdark-textSecondary leading-relaxed max-w-sm mx-auto">
                Enter your email address and we'll help you reset your
                password.
              </p>
            </div>

            {/* Success Message */}
            {submitted && (
              <div className="mb-5 px-4 py-3 rounded-lg border border-flowlime/30 bg-flowlime/10 text-xs text-flowlime">
                If an account exists with this email, password reset
                instructions will be sent to you.
              </div>
            )}

            {/* Error Message */}
            {error && (
              <div className="mb-5 px-4 py-3 rounded-lg border border-red-500/30 bg-red-500/10 text-xs text-red-400">
                {error}
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit}>

              {/* Email */}
              <div className="mb-5">
                <label className="block text-xs font-semibold text-flowdark-text mb-2">
                  Email Address
                </label>

                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-flowdark-muted" />

                  <input
                    type="email"
                    placeholder="Enter your email address"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setSubmitted(false);
                    }}
                    className="w-full h-11 bg-black border border-flowdark-border rounded-lg pl-10 pr-3 text-sm text-white placeholder:text-flowdark-muted outline-none focus:border-flowlime/60 focus:ring-1 focus:ring-flowlime/30 transition-all"
                  />
                </div>
              </div>

              {/* Submit */}
              <button
                type="submit"
                className="w-full h-11 bg-flowlime hover:bg-flowlime-hover text-flowdark rounded-lg text-sm font-bold flex items-center justify-center gap-2 flow-button"
              >
                Send Reset Link
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {resetToken && (
              <form onSubmit={handleReset} className="mt-5 border-t border-flowdark-border pt-5">
                <p className="text-xs text-flowlime mb-3">Demo reset token generated. Enter a new password.</p>
                <input value={resetToken} readOnly className="w-full mb-3 h-10 bg-black border border-flowdark-border rounded-lg px-3 text-xs text-white" />
                <input required minLength={8} type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password" className="w-full mb-3 h-10 bg-black border border-flowdark-border rounded-lg px-3 text-sm text-white" />
                <button className="w-full h-10 bg-flowlime text-flowdark rounded-lg text-sm font-bold">Set New Password</button>
              </form>
            )}

            {/* Back to Login */}
            <div className="mt-6 text-center">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 text-xs text-flowdark-textSecondary hover:text-flowlime transition-colors"
              >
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
