import {
  UserRoundPlus,
  UserRound,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
} from "lucide-react";

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../Services/api";
import Navbar from "../Components/Navbar";
import GoogleSignInButton from "../Components/GoogleSignInButton";
import ResendVerification from "../Components/ResendVerification";
import { MailCheck } from "lucide-react";

export default function Register() {
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [agreeTerms, setAgreeTerms] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [registered, setRegistered] = useState(null);

  const handleRegister = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!name || !email || !password || !confirmPassword) {
      setError("Please fill in all fields.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (!agreeTerms) {
      setError("Please agree to the Terms & Conditions.");
      return;
    }

    try {
      setLoading(true);

      const { data } = await api.post("/auth/register", {
        name,
        email,
        password,
      });

      // The account stays inactive until the emailed link is opened.
      setRegistered({ email: data.user.email, message: data.message, sent: data.verification_email_sent });
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to connect to the server."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleCredential = async (credential) => {
    setError("");
    setSuccess("");
    try {
      setLoading(true);
      const result = await api.post("/auth/google", { credential });
      sessionStorage.setItem("access_token", result.data.access_token);
      sessionStorage.setItem("user", JSON.stringify(result.data.user));
      navigate(result.data.user.role === "admin" ? "/admin/dashboard" : "/dashboard");
    } catch (err) {
      setError(err.response?.data?.detail || "Google sign-up failed.");
    } finally {
      setLoading(false);
    }
  };

  if (registered) {
    return (
      <>
        <Navbar />
        <main className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-flowdark px-4 py-12">
          <div className="w-full max-w-[450px] rounded-2xl border border-flowdark-border bg-flowdark-card p-9 text-center shadow-glow-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-flowlime/30 bg-flowlime/10">
              <MailCheck className="h-6 w-6 text-flowlime" />
            </div>
            <h1 className="mt-4 text-[22px] font-bold text-slate-900">Check your email</h1>
            <p className="mt-2 text-[13px] text-flowdark-textSecondary">
              {registered.sent ? <>We sent a verification link to <span className="font-semibold text-slate-900">{registered.email}</span>. Click <b>Verify email</b> in that message to activate your account.</> : registered.message}
            </p>
            <div className="mt-6 text-left">
              <ResendVerification initialEmail={registered.email} lockEmail startCooldown={registered.sent ? 60 : 0} />
            </div>
            <Link to="/login" className="mt-6 inline-block text-[12px] font-semibold text-flowlime hover:underline">Go to login</Link>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <Navbar />

      <main className="min-h-[calc(100vh-64px)] bg-flowdark flex items-center justify-center px-4 py-12">

        <div className="w-full max-w-[450px]">

          <div className="bg-flowdark-card border border-flowdark-border rounded-2xl p-9 shadow-glow-sm">
            {/* Icon */}
            <div className="flex justify-center mb-3">
              <div className="w-11 h-11 rounded-xl border border-flowlime/30 bg-flowlime/10 flex items-center justify-center">
                <UserRoundPlus className="w-6 h-6 text-flowlime" />
              </div>
            </div>

            {/* Heading */}
            <div className="text-center mb-6">
              <h1 className="text-[22px] font-bold text-white">
                Create Account
              </h1>

              <p className="mt-2 text-[12px] text-flowdark-muted">
                Join FlowMart today to explore and purchase workflows
              </p>
            </div>

            {/* Error */}
            {error && (
              <div className="mb-4 px-3 py-2 rounded-lg border border-red-500/30 bg-red-500/10 text-[11px] text-red-400">
                {error}
              </div>
            )}

            {/* Success */}
            {success && (
              <div className="mb-4 px-3 py-2 rounded-lg border border-flowlime/30 bg-flowlime/10 text-[11px] text-flowlime">
                {success}
              </div>
            )}

            <form onSubmit={handleRegister}>

              {/* Full Name */}
              <div className="mb-4">
                <label className="block text-[12px] font-semibold text-flowdark-text mb-2">
                  Full Name
                </label>

                <div className="relative">
                  <UserRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-flowdark-muted" />

                  <input
                    type="text"
                    placeholder="Enter your full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full h-11 bg-black border border-flowdark-border rounded-lg pl-10 pr-3 text-[12px] text-white placeholder:text-flowdark-muted outline-none focus:border-flowlime/50"
                  />
                </div>
              </div>

              {/* Email */}
              <div className="mb-4">
                <label className="block text-[12px] font-semibold text-flowdark-text mb-2">
                  Email Address
                </label>

                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-flowdark-muted" />

                  <input
                    type="email"
                    placeholder="Enter your email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full h-11 bg-black border border-flowdark-border rounded-lg pl-10 pr-3 text-[12px] text-white placeholder:text-flowdark-muted outline-none focus:border-flowlime/50"
                  />
                </div>
              </div>

              {/* Password */}
              <div className="mb-4">
                <label className="block text-[12px] font-semibold text-flowdark-text mb-2">
                  Password
                </label>

                <div className="relative">
                  <LockKeyhole className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-flowdark-muted" />

                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder="Create password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-11 bg-black border border-flowdark-border rounded-lg pl-10 pr-10 text-[12px] text-white placeholder:text-flowdark-muted outline-none focus:border-flowlime/50"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-flowdark-muted hover:text-flowlime"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Confirm Password */}
              <div className="mb-4">
                <label className="block text-[12px] font-semibold text-flowdark-text mb-2">
                  Confirm Password
                </label>

                <div className="relative">
                  <LockKeyhole className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-flowdark-muted" />

                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    placeholder="Confirm password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full h-11 bg-black border border-flowdark-border rounded-lg pl-10 pr-10 text-[12px] text-white placeholder:text-flowdark-muted outline-none focus:border-flowlime/50"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowConfirmPassword(!showConfirmPassword)
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-flowdark-muted hover:text-flowlime"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Terms */}
              <label className="flex items-center gap-2 mb-4 text-[12px] text-flowdark-textSecondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreeTerms}
                  onChange={(e) => setAgreeTerms(e.target.checked)}
                  className="w-3 h-3 accent-flowlime"
                />

                <span>
                  I agree to the{" "}
                  <Link to="/terms" target="_blank" rel="noopener" className="text-flowlime hover:text-flowlime-hover">
                    Terms & Conditions
                  </Link>{" "}
                  and{" "}
                  <Link to="/privacy" target="_blank" rel="noopener" className="text-flowlime hover:text-flowlime-hover">
                    Privacy Policy
                  </Link>
                </span>
              </label>

              {/* Register */}
              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 bg-flowlime hover:bg-flowlime-hover disabled:opacity-60 text-flowdark rounded-lg text-[12px] font-bold shadow-glow-sm flex items-center justify-center gap-2"
              >
                {loading ? "Creating Account..." : "Register"}

                {!loading && (
                  <ArrowRight className="w-4 h-4" />
                )}
              </button>
            </form>

            {/* Social Sign-up Divider */}
            <div className="flex items-center gap-3 my-5">
              <div className="flex-1 h-px bg-flowdark-border" />
              <span className="text-[11px] text-flowdark-muted uppercase">
                Or Sign Up With
              </span>
              <div className="flex-1 h-px bg-flowdark-border" />
            </div>

            <GoogleSignInButton
              text="signup_with"
              onCredential={handleGoogleCredential}
              onError={setError}
            />

            {/* Login */}
            <p className="text-center text-[12px] text-flowdark-muted mt-5">
              Already have an account?{" "}
              <Link
                to="/login"
                className="text-flowlime font-semibold hover:text-flowlime-hover"
              >
                Login
              </Link>
            </p>

          </div>
        </div>
      </main>
    </>
  );
}
