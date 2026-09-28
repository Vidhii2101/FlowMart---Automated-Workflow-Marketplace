import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  UserRound,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
} from "lucide-react";
import axios from "axios";
import Navbar from "../Components/Navbar";

export default function Login() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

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

      const response = await axios.post(
        "http://localhost:8000/auth/login",
        {
          email,
          password,
        }
      );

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
    alert("Google login will be connected next.");
  };

  // GitHub Login
  const handleGithubLogin = () => {
    alert("GitHub login will be connected next.");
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
            <div className="grid grid-cols-2 gap-2">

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

              {/* GitHub */}
              <button
                type="button"
                onClick={handleGithubLogin}
                className="h-10 bg-black border border-flowdark-border hover:border-flowlime/50 rounded-lg text-[12px] font-semibold text-white flex items-center justify-center gap-2 transition-colors"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="white"
                  aria-hidden="true"
                >
                  <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.1.78-.25.78-.55v-2.17c-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.27-1.69-1.27-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.02 1.75 2.68 1.25 3.33.96.1-.74.4-1.25.73-1.54-2.55-.29-5.23-1.27-5.23-5.67 0-1.25.45-2.27 1.18-3.07-.12-.29-.51-1.45.11-3.02 0 0 .96-.31 3.15 1.17A10.9 10.9 0 0 1 12 5.89c.97 0 1.95.13 2.86.38 2.19-1.48 3.15-1.17 3.15-1.17.62 1.57.23 2.73.11 3.02.73.8 1.18 1.82 1.18 3.07 0 4.41-2.69 5.37-5.25 5.65.41.35.78 1.04.78 2.1v3.11c0 .3.21.66.79.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
                </svg>

                Continue with GitHub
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