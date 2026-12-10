import { Search, X, ArrowRight, Lock, Zap, Mail, FileSpreadsheet, MessageSquare, Share2, FileText, Sparkles, CheckSquare, Cloud, Workflow } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import Navbar from "../Components/Navbar";
import Footer from "../Components/Footer";
import { Link, useSearchParams } from "react-router-dom";
import BuyerPageLayout from "../Components/BuyerPageLayout";
import api from "../Services/api";

function getLoggedInUser() {
  const token = localStorage.getItem("access_token") || sessionStorage.getItem("access_token");
  const raw = localStorage.getItem("user") || sessionStorage.getItem("user");
  if (!token || !raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export default function Browse() {
  const [searchParams] = useSearchParams();
  const [user] = useState(getLoggedInUser);
  const isLoggedIn = Boolean(user);
  const showSidebar = user?.role === "buyer";
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [category, setCategory] = useState(searchParams.get("category") || "All");
  const [sort, setSort] = useState("Latest");
  const [workflows, setWorkflows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let isMounted = true;

    const fetchWorkflows = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await api.get("/workflows/");

        if (!Array.isArray(response.data)) {
          throw new Error("Unexpected workflow response");
        }

        const formattedWorkflows = response.data.map((workflow) => ({
          ...workflow,
          title: workflow.name,
          icon: workflow.name?.trim()?.charAt(0)?.toUpperCase() || "W",
          // Accept common image field names returned by the backend.
          thumbnail:
            workflow.thumbnail_url ||
            workflow.thumbnail ||
            workflow.image_url ||
            workflow.image ||
            "",
          price: Number(workflow.price ?? 0),
        }));

        if (isMounted) {
          setWorkflows(formattedWorkflows);
        }
      } catch {
        if (isMounted) {
          setError(
            "Unable to load workflows. Check that the backend is running and try again."
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchWorkflows();

    return () => {
      isMounted = false;
    };
  }, []);

  const categories = useMemo(
    () => ["All", ...new Set(workflows.map((workflow) => workflow.category).filter(Boolean))],
    [workflows]
  );

  const filteredWorkflows = useMemo(() => {
    let result = workflows.filter((workflow) => {
      const title = workflow.title || workflow.name || "";
      const description = workflow.description || "";
      const matchesSearch =
        title.toLowerCase().includes(search.toLowerCase()) ||
        description.toLowerCase().includes(search.toLowerCase());

      const matchesCategory =
        category === "All" || workflow.category === category;

      return matchesSearch && matchesCategory;
    });

    if (sort === "Price: Low to High") {
      result.sort((a, b) => a.price - b.price);
    } else if (sort === "Price: High to Low") {
      result.sort((a, b) => b.price - a.price);
    } else {
      result.sort((a, b) => Number(b.id) - Number(a.id));
    }

    return result;
  }, [workflows, search, category, sort]);

  const clearFilters = () => {
    setSearch("");
    setCategory("All");
    setSort("Latest");
  };

  const hasFilters = search !== "" || category !== "All" || sort !== "Latest";

  const content = (
    <>
      <section className="mb-10">
        <div className="bg-flowdark-card border border-flowdark-border rounded-2xl p-4">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_auto] gap-3">
            <div className="flex items-center bg-flowdark-surface border border-flowdark-border rounded-xl px-4 focus-within:border-flowlime/50 transition">
              <Search className="w-5 h-5 text-flowdark-muted shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search workflows..."
                className="w-full bg-transparent outline-none px-3 py-3 text-sm text-white placeholder:text-flowdark-muted"
              />
            </div>

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="bg-flowdark-surface border border-flowdark-border rounded-xl px-4 py-3 text-sm text-white outline-none hover:border-flowlime/50 transition cursor-pointer"
            >
              {categories.map((item) => (
                <option key={item} value={item}>
                  {item === "All" ? "All Categories" : item}
                </option>
              ))}
            </select>

            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="bg-flowdark-surface border border-flowdark-border rounded-xl px-4 py-3 text-sm text-white outline-none hover:border-flowlime/50 transition cursor-pointer"
            >
              <option value="Latest">Latest</option>
              <option value="Price: Low to High">Price: Low to High</option>
              <option value="Price: High to Low">Price: High to Low</option>
            </select>
          </div>

          {hasFilters && (
            <div className="flex items-center justify-between mt-4 pt-4 border-t border-flowdark-border">
              <p className="text-xs text-flowdark-textSecondary">
                Showing {filteredWorkflows.length} of {workflows.length} workflows
              </p>
              <button
                onClick={clearFilters}
                className="flex items-center gap-1.5 text-xs font-medium text-flowdark-textSecondary hover:text-flowlime transition"
              >
                <X className="w-3.5 h-3.5" />
                Clear filters
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="flex items-center justify-between mb-5">
        <div>
          <h2 className="text-xl sm:text-2xl font-semibold text-white">
            Available Workflows
          </h2>
          <p className="text-sm text-flowdark-textSecondary mt-1">
            Choose a workflow and explore what it can automate.
          </p>
        </div>
      </section>

      {loading ? (
        <section className="bg-flowdark-card border border-flowdark-border rounded-2xl py-16 px-6 text-center">
          <p className="text-sm text-flowdark-textSecondary">Loading workflows...</p>
        </section>
      ) : error ? (
        <section className="bg-flowdark-card border border-flowdark-border rounded-2xl py-16 px-6 text-center">
          <h3 className="text-lg font-semibold text-white">Could not load workflows</h3>
          <p className="mt-2 text-sm text-red-400">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="mt-5 text-sm font-medium text-flowlime hover:underline"
          >
            Try again
          </button>
        </section>
      ) : filteredWorkflows.length > 0 ? (
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          {filteredWorkflows.map((workflow) => (
            <WorkflowCard key={workflow.id} workflow={workflow} canViewDetails={isLoggedIn} />
          ))}
        </section>
      ) : (
        <section className="bg-flowdark-card border border-flowdark-border rounded-2xl py-16 px-6 text-center">
          <div className="w-12 h-12 mx-auto rounded-xl bg-flowdark-surface border border-flowdark-border flex items-center justify-center">
            <Search className="w-5 h-5 text-flowdark-muted" />
          </div>
          <h3 className="mt-5 text-lg font-semibold text-white">
            No workflows found
          </h3>
          <p className="mt-2 text-sm text-flowdark-textSecondary">
            {workflows.length === 0
              ? "There are no workflows in the database yet."
              : "Try changing your search or category filter."}
          </p>
          {hasFilters && (
            <button
              onClick={clearFilters}
              className="mt-5 text-sm font-medium text-flowlime hover:underline"
            >
              Clear filters
            </button>
          )}
        </section>
      )}

    </>
  );

  if (showSidebar) {
    return (
      <BuyerPageLayout
        title="Browse Workflows"
        description="Discover ready-to-use automation workflows that help you reduce repetitive tasks and save time."
      >
        <div className="mt-8">
          <p className="mb-4 text-sm text-slate-500">
            {filteredWorkflows.length} {filteredWorkflows.length === 1 ? "workflow found" : "workflows found"}
          </p>
          {content}
        </div>
      </BuyerPageLayout>
    );
  }

  return (
    <div className="min-h-screen bg-flowdark text-flowdark-text">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-14">
        <section className="mb-10">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <Zap className="w-4 h-4 text-flowlime" />
                <span className="text-xs font-semibold uppercase tracking-widest text-flowlime">
                  Automation Library
                </span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white">
                Browse Workflows
              </h1>

              <p className="mt-4 max-w-2xl text-sm sm:text-base text-flowdark-textSecondary">
                Discover ready-to-use automation workflows that help you reduce
                repetitive tasks and save time.
              </p>
            </div>

            <div className="text-left md:text-right">
              <p className="text-2xl font-bold text-white">
                {filteredWorkflows.length}
              </p>
              <p className="text-xs text-flowdark-muted">
                {filteredWorkflows.length === 1 ? "workflow found" : "workflows found"}
              </p>
            </div>
          </div>
        </section>

        {content}

        <section className="mt-14 bg-flowdark-card border border-flowdark-border rounded-2xl p-8 md:p-10">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Zap className="w-4 h-4 text-flowlime" />
                <span className="text-xs font-semibold uppercase tracking-wider text-flowlime">
                  FlowMart
                </span>
              </div>
              <h2 className="text-2xl font-bold text-white">Ready to automate?</h2>
              <p className="mt-2 text-sm text-flowdark-textSecondary max-w-xl">
                Choose a workflow that matches your task and get started with automation.
              </p>
            </div>

            <Link
              to="/"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-flowdark-border text-white text-sm font-medium hover:border-flowlime/50 hover:text-flowlime transition"
            >
              Back to Home
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

function WorkflowCard({ workflow, canViewDetails }) {
  const title = workflow.title || workflow.name || "Workflow";
  return (
    <div className="group bg-flowdark-card border border-flowdark-border rounded-2xl overflow-hidden hover:border-flowlime/60 hover:-translate-y-1 transition-all duration-300 shadow-lg shadow-black/10">
      <div className={`relative h-40 overflow-hidden bg-gradient-to-br ${getThumbnailStyle(workflow)}`}>
        {/* Soft decorative shapes create a thumbnail-style banner without requiring image files. */}
        <div className="absolute -right-8 -top-12 h-40 w-40 rounded-full border-[18px] border-white/10" />
        <div className="absolute -left-10 -bottom-16 h-44 w-44 rounded-full bg-white/10 blur-sm" />
        <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "radial-gradient(circle, white 1px, transparent 1.5px)", backgroundSize: "18px 18px" }} />
        <div className="relative flex h-full items-center justify-center">
          <div className="flex h-24 w-24 items-center justify-center rounded-3xl border border-white/60 bg-white/90 shadow-2xl shadow-black/20 transition-transform duration-300 group-hover:scale-110">
            {getWorkflowIcon(workflow)}
          </div>
          <div className="absolute bottom-3 right-3 rounded-full border border-white/30 bg-black/20 px-3 py-1 text-[10px] font-bold tracking-[0.18em] text-white backdrop-blur-sm">FLOWMART</div>
        </div>
        <span className="absolute left-3 top-3 rounded-full border border-white/30 bg-black/25 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur-sm">
          {workflow.category || "Workflow"}
        </span>
      </div>

      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-semibold text-white leading-snug group-hover:text-flowlime transition-colors">{title}</h3>
          <span className="shrink-0 text-sm font-bold text-flowlime">₹{Number(workflow.price).toFixed(2)}</span>
        </div>
        <p className="mt-3 text-sm text-flowdark-textSecondary leading-6 min-h-[48px]">{workflow.description}</p>
        <div className="mt-5 pt-4 border-t border-flowdark-border flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-xs text-flowdark-muted"><Zap className="h-3.5 w-3.5 text-flowlime" /> Ready to use</span>
          {canViewDetails ? (
            <Link to={`/workflow/${workflow.id}`} className="inline-flex items-center gap-2 rounded-lg border border-flowlime/60 px-3.5 py-2 text-sm font-medium text-white hover:bg-flowlime hover:text-black transition-all">
              View Details <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <Link to="/login" title="Log in to see details and buy this workflow" className="inline-flex items-center gap-2 rounded-lg border border-flowdark-border px-3.5 py-2 text-sm font-medium text-flowdark-textSecondary hover:border-flowlime/60 hover:text-flowlime transition-all">
              <Lock className="h-3.5 w-3.5" /> Log in to view
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

// CSS-generated thumbnail art: no image files or backend image fields are required.
function getWorkflowIcon(workflow) {
  const value = `${workflow.category || ""} ${workflow.title || workflow.name || ""}`.toLowerCase();
  const iconClass = "h-12 w-12";
  // Brand-inspired app symbols, styled to fit FlowMart's dark/neon-green theme.
  if (value.includes("gmail") || value.includes("email") || value.includes("mail")) return <Mail className={`${iconClass} text-red-500`} strokeWidth={2.4} />;
  if (value.includes("sheet") || value.includes("spreadsheet") || value.includes("excel")) return <FileSpreadsheet className={`${iconClass} text-emerald-600`} strokeWidth={2.4} />;
  if (value.includes("drive") || value.includes("google")) return <GoogleMark />;
  if (value.includes("calendar")) return <span className="text-4xl font-black text-blue-600">31</span>;
  if (value.includes("slack") || value.includes("message") || value.includes("notification")) return <MessageSquare className={`${iconClass} text-violet-600`} strokeWidth={2.4} />;
  if (value.includes("social") || value.includes("marketing")) return <Share2 className={`${iconClass} text-sky-600`} strokeWidth={2.4} />;
  if (value.includes("pdf") || value.includes("document")) return <FileText className={`${iconClass} text-rose-600`} strokeWidth={2.4} />;
  if (value.includes("ai") || value.includes("content") || value.includes("chatgpt")) return <Sparkles className={`${iconClass} text-teal-600`} strokeWidth={2.4} />;
  if (value.includes("notion") || value.includes("task")) return <CheckSquare className={`${iconClass} text-slate-800`} strokeWidth={2.4} />;
  if (value.includes("cloud") || value.includes("backup")) return <Cloud className={`${iconClass} text-blue-600`} strokeWidth={2.4} />;
  return <Workflow className={`${iconClass} text-emerald-600`} strokeWidth={2.4} />;
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="h-14 w-14" aria-label="Google app" role="img">
      <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.8 6.1-15Z" />
      <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.1c-1.8 1.2-4.1 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20 20 0 0 0 24 44Z" />
      <path fill="#FBBC05" d="M12.6 27.6a12 12 0 0 1 0-7.2v-5.3H5.8a20 20 0 0 0 0 17.8l6.8-5.3Z" />
      <path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3.1l5.8-5.8C34.1 6 29.5 4 24 4A20 20 0 0 0 5.8 15.1l6.8 5.3C14.2 15.6 18.7 12 24 12Z" />
    </svg>
  );
}

function getThumbnailStyle(workflow) {
  const value = `${workflow.category || ""} ${workflow.title || workflow.name || ""}`.toLowerCase();
  if (value.includes("gmail") || value.includes("email") || value.includes("mail")) return "from-sky-200 via-blue-100 to-indigo-300";
  if (value.includes("sheet") || value.includes("spreadsheet") || value.includes("excel")) return "from-emerald-200 via-green-100 to-teal-300";
  if (value.includes("drive") || value.includes("google")) return "from-green-200 via-emerald-100 to-cyan-200";
  if (value.includes("calendar")) return "from-blue-200 via-sky-100 to-indigo-200";
  if (value.includes("slack") || value.includes("message") || value.includes("notification")) return "from-violet-300 via-purple-100 to-fuchsia-200";
  if (value.includes("social") || value.includes("marketing")) return "from-sky-200 via-blue-100 to-cyan-300";
  if (value.includes("pdf") || value.includes("document")) return "from-orange-200 via-rose-100 to-red-200";
  if (value.includes("ai") || value.includes("content") || value.includes("chatgpt")) return "from-teal-200 via-cyan-100 to-emerald-200";
  if (value.includes("notion") || value.includes("task")) return "from-slate-200 via-gray-100 to-blue-200";
  if (value.includes("cloud") || value.includes("backup")) return "from-blue-200 via-sky-100 to-cyan-200";
  return "from-slate-200 via-gray-100 to-emerald-200";
}

