import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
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

export default function Login() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => {
      if (window.google?.accounts?.id) {
        window.google.accounts.id.initialize({
          client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
          callback: async (response) => {
            try {
              setLoading(true);
              const result = await api.post("/auth/google", { credential: response.credential });
              const storage = rememberMe ? localStorage : sessionStorage;
              storage.setItem("access_token", result.data.access_token);
              storage.setItem("user", JSON.stringify(result.data.user));
              navigate(result.data.user.role === "admin" ? "/admin/dashboard" : "/dashboard");
            } catch (err) {
              setError(err.response?.data?.detail || "Google sign-in failed.");
            } finally {
              setLoading(false);
            }
          },
        });
      }
    };
    document.head.appendChild(script);
    return () => document.head.removeChild(script);
  }, [navigate, rememberMe]);

  // Normal Login
  const handleLogin = async (e) => {
    e.preventDefault();

    setError("");

    if (!email || !password) {
      setError("Please enter your email and password.");
      return;
    }

    try {
      setLoading(true);
const response = await api.post("/auth/login", {
  email,
  password,
});

      const { access_token, user } = response.data;

      if (rememberMe) {
        localStorage.setItem("access_token", access_token);
        localStorage.setItem("user", JSON.stringify(user));
      } else {
        sessionStorage.setItem("access_token", access_token);
        sessionStorage.setItem("user", JSON.stringify(user));
      }

      if (user.role === "admin") {
        navigate("/admin/dashboard");
      } else {
        navigate("/dashboard");
      }
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Invalid email or password."
      );
    } finally {
      setLoading(false);
    }
  };

  // Google Login
  const handleGoogleLogin = () => {
    if (!import.meta.env.VITE_GOOGLE_CLIENT_ID || !window.google?.accounts?.id) {
      setError("Google sign-in is not configured yet.");
      return;
    }
    window.google.accounts.id.prompt();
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

            {/* Error */}
            {error && (
              <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-400">
                {error}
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
              <button
                type="button"
                onClick={handleGoogleLogin}
                className="h-10 bg-black border border-flowdark-border hover:border-flowlime/50 rounded-lg text-[12px] font-semibold text-white flex items-center justify-center gap-2 transition-colors"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.27-2.09 3.57-5.17 3.57-8.64Z"
                  />

                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.76-2.11-6.71-4.95H1.29v3.09A12 12 0 0 0 12 24Z"
                  />

                  <path
                    fill="#FBBC05"
                    d="M5.29 14.29A7.2 7.2 0 0 1 4.91 12c0-.8.14-1.58.38-2.29V6.62H1.29A12 12 0 0 0 0 12c0 1.94.46 3.78 1.29 5.38l4-3.09Z"
                  />

                  <path
                    fill="#EA4335"
                    d="M12 4.76c1.76 0 3.34.61 4.58 1.81l3.43-3.43C17.94 1.12 15.24 0 12 0A12 12 0 0 0 1.29 6.62l4 3.09C6.24 6.87 8.88 4.76 12 4.76Z"
                  />
                </svg>

                Continue with Google
              </button>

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

    </div>
  );
}
