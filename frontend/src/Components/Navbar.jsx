import React from "react";
import { Zap, User } from "lucide-react";
import { Link, useLocation } from "react-router-dom";

export default function Navbar() {
  const location = useLocation();

  return (
    <header className="sticky top-0 z-40 w-full border-b border-flowdark-border bg-flowdark/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">

        {/* Brand Logo */}
        <Link
          to="/"
          className="flex items-center gap-2 cursor-pointer group select-none"
        >
          <div className="w-9 h-9 rounded-lg bg-flowlime flex items-center justify-center text-flowdark font-extrabold shadow-glow-sm group-hover:scale-105 transition-transform">
            <Zap className="w-5 h-5 fill-flowdark text-flowdark" />
          </div>

          <div>
            <span className="text-xl font-bold tracking-tight text-white group-hover:text-flowlime transition-colors">
              FLOW<span className="text-flowlime">MART</span>
            </span>

            <span className="block text-[10px] text-flowdark-muted uppercase tracking-widest -mt-1 font-semibold">
              Workflows
            </span>
          </div>
        </Link>

        {/* Navigation */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-flowdark-textSecondary">

          <Link
            to="/browse"
            className={`hover:text-flowlime transition-colors ${
              location.pathname === "/browse"
                ? "text-flowlime font-semibold"
                : ""
            }`}
          >
            Browse Workflows
          </Link>

          <Link
            to="/browse"
            className="hover:text-flowlime transition-colors"
          >
            Categories
          </Link>

          <Link
            to="/"
            className="hover:text-flowlime transition-colors"
          >
            About
          </Link>

          <Link
            to="/"
            className="hover:text-flowlime transition-colors"
          >
            Contact
          </Link>

        </nav>

        {/* Auth Buttons */}
        <div className="flex items-center gap-3">

        {/* Login */}
        <Link
          to="/login"
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition-all ${
          location.pathname === "/login"
          ? "bg-flowlime text-flowdark shadow-glow-sm"
          : "text-white border border-flowdark-border hover:text-flowlime hover:border-flowlime/50"
          }`}
        >
          Login
        </Link>

        {/* Sign Up */}
        <Link
          to="/register"
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition-all ${
          location.pathname === "/register"
          ? "bg-flowlime text-flowdark shadow-glow-sm"
          : "text-white border border-flowdark-border hover:text-flowlime hover:border-flowlime/50"
          }`}
        >
          Sign Up
        </Link>

        </div>
      </div>
    </header>
  );
}