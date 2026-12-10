import { Link } from "react-router-dom";
import { Send, Zap } from "lucide-react";
import { useState } from "react";
import api from "../Services/api";

function isBuyerLoggedIn() {
  const raw = localStorage.getItem("user") || sessionStorage.getItem("user");
  try { return raw ? JSON.parse(raw).role === "buyer" : false; } catch { return false; }
}

export default function Footer() {
  const isBuyer = isBuyerLoggedIn();
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);

  const subscribe = async (event) => {
    event.preventDefault();
    if (!email) return;
    await api.post("/newsletter/subscribe", { email });
    setSubscribed(true);
  };

  return (
    <footer className="border-t border-flowdark-border bg-flowdark-surface">

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">

        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">

          {/* Brand */}
          <div>

            <Link
              to="/"
              className="flex items-center gap-2"
            >
              <div className="w-8 h-8 rounded-lg bg-flowlime flex items-center justify-center text-flowdark">
                <Zap className="w-4 h-4 fill-flowdark" />
              </div>

              <span className="text-lg font-bold text-white">
                FLOW<span className="text-flowlime">MART</span>
              </span>
            </Link>

            <p className="mt-4 text-[11px] leading-relaxed text-flowdark-muted max-w-xs">
              FlowMart is the marketplace for pre-built automation
              workflows. Discover, test, and purchase ready-to-run
              automations for n8n, webhook pipelines, and modern SaaS
              tools.
            </p>

            <p className="mt-4 text-[11px] font-semibold text-flowlime">
              Automate. Save Time. Grow Faster.
            </p>

          </div>

          {/* Quick Links */}
          <div>

            <h3 className="text-[10px] font-bold uppercase text-white tracking-wide">
              Quick Links
            </h3>

            <div className="mt-4 space-y-2 text-[11px] text-flowdark-muted">

              <Link
                to="/browse"
                className="block hover:text-flowlime"
              >
                Browse Workflows
              </Link>

              {isBuyer && (
                <Link
                  to="/categories"
                  className="block hover:text-flowlime"
                >
                  Categories
                </Link>
              )}

              <Link
                to="/about"
                className="block hover:text-flowlime"
              >
                About Us
              </Link>

              <Link
                to="/contact"
                className="block hover:text-flowlime"
              >
                Contact Us
              </Link>

            </div>

          </div>

          {/* Support */}
          <div>

            <h3 className="text-[10px] font-bold uppercase text-white tracking-wide">
              Support
            </h3>

            <div className="mt-4 space-y-2 text-[11px] text-flowdark-muted">

              <Link
                to="/contact"
                className="block hover:text-flowlime"
              >
                Help & Support
              </Link>

              <Link
                to="/privacy"
                className="block hover:text-flowlime"
              >
                Privacy Policy
              </Link>

              <Link
                to="/terms"
                className="block hover:text-flowlime"
              >
                Terms & Conditions
              </Link>

              <Link
                to="/refund-policy"
                className="block hover:text-flowlime"
              >
                Refund Policy
              </Link>

            </div>

          </div>

          {/* Stay Updated */}
          <div>

            <h3 className="text-[10px] font-bold uppercase text-white tracking-wide">
              Stay Updated
            </h3>

            <p className="mt-4 text-[11px] text-flowdark-muted leading-relaxed">
              Subscribe to get notified about newly published
              workflows and templates.
            </p>

            <form onSubmit={subscribe} className="mt-3 flex items-center border border-flowdark-border rounded-lg overflow-hidden bg-black">

              <input
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="flex-1 min-w-0 bg-transparent px-3 py-2 text-[10px] text-white placeholder:text-flowdark-muted outline-none"
              />

              <button
                type="submit"
                className="mr-1 w-7 h-7 rounded-md bg-flowlime flex items-center justify-center text-flowdark hover:bg-flowlime-hover transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
              </button>

            </form>
            {subscribed && <p className="mt-2 text-[10px] text-flowlime">You are subscribed.</p>}

          </div>

        </div>

      </div>

    </footer>
  );
}
