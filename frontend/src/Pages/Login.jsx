import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  UserRound,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
} from "lucide-react";
import api from "../Services/api";
import Navbar from "../Components/Navbar";
import GoogleSignInButton from "../Components/GoogleSignInButton";
import OtpModal from "../Components/OtpModal";
import ResendVerification from "../Components/ResendVerification";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const verifiedEmail = location.state?.verifiedEmail || "";
  const passwordChanged = Boolean(location.state?.passwordChanged);

  const [email, setEmail] = useState(verifiedEmail);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [unverifiedEmail, setUnverifiedEmail] = useState("");
  const [challenge, setChallenge] = useState(null);

  const finishLogin = ({ access_token, user }) => {
    const storage = rememberMe ? localStorage : sessionStorage;
    storage.setItem("access_token", access_token);
    storage.setItem("user", JSON.stringify(user));
    navigate(user.role === "admin" ? "/admin/dashboard" : "/dashboard");
  };

  const handleGoogleCredential = async (credential) => {
    setError("");
    try {
      setLoading(true);
      const result = await api.post("/auth/google", { credential });
      finishLogin(result.data);
    } catch (err) {
      setError(err.response?.data?.detail || "Google sign-in failed.");
    } finally {
      setLoading(false);
    }
  };

  // Normal Login
  const handleLogin = async (e) => {
    e.preventDefault();

    setError("");

    if (!email || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setUnverifiedEmail("");
    try {
      setLoading(true);
      // Step 1: check the password. The server then emails a 6-digit code.
      const { data } = await api.post("/auth/login", { email, password });
      setChallenge(data);
    } catch (err) {
      const detail = err.response?.data?.detail;
      if (detail?.code === "email_not_verified") {
        setUnverifiedEmail(detail.email || email);
        setError(detail.message);
      } else {
        setError(typeof detail === "string" ? detail : detail?.message || "Invalid email or password.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-flowdark text-flowdark-text">

      {/* Navbar */}
      <Navbar />

      {/* Login Area */}
      <main className="min-h-[696px] flex items-center justify-center px-4 py-16">

        <div className="w-full max-w-[450px]">

          {/* Login Card */}
          <div className="bg-flowdark-card border border-flowdark-border rounded-2xl p-9 shadow-glow-sm">

            {/* Icon */}
            <div className="flex justify-center mb-3">
              <div className="w-11 h-11 rounded-xl border border-flowlime/30 bg-flowlime/10 flex items-center justify-center shadow-glow-sm">
                <UserRound className="w-6 h-6 text-flowlime" />
              </div>
            </div>

            {/* Heading */}
            <div className="text-center mb-6">
              <h1 className="text-[22px] font-bold text-white">
                Welcome Back!
              </h1>

              <p className="mt-2 text-[12px] text-flowdark-muted">
                Login to your FlowMart account to manage your workflows
              </p>
            </div>

            {passwordChanged && !error && (
              <div className="mb-4 rounded-lg border border-green-300 bg-green-50 px-3 py-2 text-[11px] text-green-700">
                Your password has been changed. Log in with your new password.
              </div>
            )}

            {verifiedEmail && !error && (
              <div className="mb-4 rounded-lg border border-green-300 bg-green-50 px-3 py-2 text-[11px] text-green-700">
                Your email is verified. Log in to continue.
              </div>
            )}

            {/* Error */}
            {error && (
              <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-400">
                {error}
              </div>
            )}
            {unverifiedEmail && (
              <div className="mb-4">
                <ResendVerification initialEmail={unverifiedEmail} lockEmail />
              </div>
            )}

            {/* Login Form */}
            <form onSubmit={handleLogin}>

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
                    className="w-full h-11 bg-black border border-flowdark-border rounded-lg pl-10 pr-3 text-[12px] text-white placeholder:text-flowdark-muted outline-none focus:border-flowlime/50 transition-colors"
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
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-11 bg-black border border-flowdark-border rounded-lg pl-10 pr-10 text-[12px] text-white placeholder:text-flowdark-muted outline-none focus:border-flowlime/50 transition-colors"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-flowdark-muted hover:text-flowlime transition-colors"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Remember + Forgot */}
              <div className="flex items-center justify-between mb-4">

                <label className="flex items-center gap-2 text-[12px] text-flowdark-textSecondary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) =>
                      setRememberMe(e.target.checked)
                    }
                    className="w-3 h-3 accent-flowlime"
                  />

                  Remember Me
                </label>

                <Link
                  to="/forgot-password"
                  className="text-[11px] text-flowlime hover:text-flowlime-hover transition-colors"
                >
                  Forgot Password?
                </Link>

              </div>

              {/* Login Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 bg-flowlime hover:bg-flowlime-hover disabled:opacity-60 text-flowdark rounded-lg text-[12px] font-bold transition-all shadow-glow-sm flex items-center justify-center gap-2"
              >
                {loading ? "Logging in..." : "Login"}

                {!loading && (
                  <ArrowRight className="w-4 h-4" />
                )}
              </button>

            </form>

            {/* Social Login Divider */}
            <div className="flex items-center gap-3 my-5">
              <div className="flex-1 h-px bg-flowdark-border" />

              <span className="text-[11px] text-flowdark-muted uppercase">
                Or Continue With
              </span>

              <div className="flex-1 h-px bg-flowdark-border" />
            </div>

            {/* Social Login Buttons */}
            <div className="grid grid-cols-1 gap-2">

              {/* Google */}
              <GoogleSignInButton
                text="continue_with"
                onCredential={handleGoogleCredential}
                onError={setError}
              />

            </div>

            {/* Register */}
            <p className="text-center text-[12px] text-flowdark-muted mt-5">
              Don't have an account?{" "}
              <Link
                to="/register"
                className="text-flowlime font-semibold hover:text-flowlime-hover"
              >
                Register
              </Link>
            </p>

          </div>
        </div>
      </main>


      {challenge && (
        <OtpModal
          challenge={challenge}
          onVerified={finishLogin}
          onClose={(message) => { setChallenge(null); if (message) setError(message); }}
        />
      )}
    </div>
  );
}
