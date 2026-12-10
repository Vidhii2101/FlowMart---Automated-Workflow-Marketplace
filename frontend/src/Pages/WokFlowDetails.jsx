import { ArrowLeft, CheckCircle, Play, ShoppingCart } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import api from "../Services/api";
import { isOwned, purchaseWorkflow as payForWorkflow } from "../Services/razorpay";
import Navbar from "../Components/Navbar";

export default function WorkflowDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [workflow, setWorkflow] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [owned, setOwned] = useState(false);
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    api.get(`/workflows/${id}`)
      .then((response) => setWorkflow(response.data))
      .catch((err) => setError(err.response?.data?.detail || "Unable to load workflow."))
      .finally(() => setLoading(false));
    api.get("/orders/me")
      .then((response) => setOwned(response.data.some((order) => String(order.workflow_id) === String(id) && isOwned(order))))
      .catch(() => {});
  }, [id]);

  const purchaseWorkflow = async () => {
    setError("");
    setMessage("");
    setPaying(true);
    try {
      const order = await payForWorkflow(id);
      setMessage(`Payment successful. Order #${order.id} is ready.`);
      setOwned(true);
      navigate(`/my-workflows/${id}`);
    } catch (err) {
      if (err.response?.status === 401) navigate("/login");
      else if (err.response?.status === 409) setOwned(true);
      else if (err.cancelled) setMessage("Payment cancelled. You can try again anytime.");
      else setError(err.response?.data?.detail || err.message || "Unable to purchase workflow.");
    } finally {
      setPaying(false);
    }
  };

  if (loading) return <div className="min-h-screen bg-flowdark text-white flex items-center justify-center">Loading workflow...</div>;
  if (!workflow) return <div className="min-h-screen bg-flowdark text-red-400 flex items-center justify-center">{error || "Workflow not found"}</div>;

  return (
    <div className="min-h-screen bg-flowdark text-flowdark-text">
      <Navbar />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">

        {/* Back */}
        <Link
          to="/browse"
          className="inline-flex items-center gap-2 text-sm text-flowdark-textSecondary hover:text-flowlime mb-8"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Workflows
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Left - Details */}
          <div className="lg:col-span-2">

            <div className="bg-flowdark-card border border-flowdark-border rounded-2xl p-7">

              <div className="w-16 h-16 rounded-2xl bg-flowlime/10 border border-flowlime/20 flex items-center justify-center text-2xl font-bold text-flowlime mb-6">
                G
              </div>

              <span className="text-xs font-semibold uppercase tracking-wider text-flowlime">
                Productivity
              </span>

              <h1 className="text-3xl sm:text-4xl font-bold text-white mt-3">
                {workflow.name}
              </h1>

              <p className="mt-4 text-sm leading-7 text-flowdark-textSecondary">
                {workflow.description}
              </p>

              {/* How it works */}
              <div className="mt-8">
                <h2 className="text-xl font-bold text-white mb-4">
                  How It Works
                </h2>

                <div className="space-y-3">

                  <Step number="1" text="Connect the required trigger and account." />
                  <Step number="2" text="Configure the workflow inputs for your use case." />
                  <Step number="3" text="Run the workflow and monitor the result." />

                </div>
              </div>

              {/* Included */}
              <div className="mt-8">
                <h2 className="text-xl font-bold text-white mb-4">
                  What's Included
                </h2>

                <div className="space-y-3">
                  <Feature text="Ready-to-use automation workflow" />
                  <Feature text={`${workflow.category} automation`} />
                  <Feature text="Easy setup instructions" />
                </div>
              </div>

            </div>
          </div>

          {/* Right - Purchase Card */}
          <div>

            <div className="bg-flowdark-card border border-flowdark-border rounded-2xl p-6 sticky top-24">

              <p className="text-sm text-flowdark-muted">
                Workflow Price
              </p>

              <div className="text-3xl font-bold text-flowlime mt-2">
                ₹{Number(workflow.price).toFixed(2)}
              </div>

              <p className="text-xs text-flowdark-muted mt-2">
                One-time purchase · Secure payment by Razorpay
              </p>

              {owned ? (
                <Link to={`/my-workflows/${id}`} className="w-full mt-6 h-10 bg-flowlime hover:bg-flowlime-hover text-flowdark rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-colors">
                  <Play className="w-4 h-4" />
                  Set up &amp; run
                </Link>
              ) : (
                <button onClick={purchaseWorkflow} disabled={paying} className="w-full mt-6 h-10 bg-flowlime hover:bg-flowlime-hover disabled:opacity-60 disabled:cursor-not-allowed text-flowdark rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-colors">
                  <ShoppingCart className="w-4 h-4" />
                  {paying ? "Processing..." : Number(workflow.price) > 0 ? `Pay ₹${Number(workflow.price).toFixed(2)}` : "Get for Free"}
                </button>
              )}

              {message && <p className="mt-4 text-xs text-flowlime">{message}</p>}
              {error && <p className="mt-4 text-xs text-red-400">{error}</p>}

              <div className="border-t border-flowdark-border mt-6 pt-5">
                <p className="text-xs text-flowdark-textSecondary">
                  After purchase, connect your apps and run it from
                  My Workflows.
                </p>
              </div>

            </div>

          </div>

        </div>
      </main>
    </div>
  );
}

function Step({ number, text }) {
  return (
    <div className="flex items-start gap-3">
      <div className="w-7 h-7 shrink-0 rounded-full bg-flowlime/10 border border-flowlime/20 flex items-center justify-center text-xs font-bold text-flowlime">
        {number}
      </div>

      <p className="text-sm text-flowdark-textSecondary pt-1">
        {text}
      </p>
    </div>
  );
}

function Feature({ text }) {
  return (
    <div className="flex items-center gap-3">
      <CheckCircle className="w-4 h-4 text-flowlime" />

      <span className="text-sm text-flowdark-textSecondary">
        {text}
      </span>
    </div>
  );
}
