import { ArrowRight, Coins, Link2, Play, Search, ShieldCheck, Zap } from "lucide-react";
import { Link } from "react-router-dom";
import Navbar from "../Components/Navbar";
import Footer from "../Components/Footer";

const STEPS = [
  { icon: Search, title: "Find a workflow", text: "Browse ready-made automations for email, spreadsheets, documents, messaging and more." },
  { icon: ShieldCheck, title: "Buy it once", text: "Pay securely with Razorpay. The workflow is yours to run whenever you need it." },
  { icon: Link2, title: "Connect your apps", text: "Sign in to the apps the workflow uses, like Gmail or Google Drive, and fill in your details." },
  { icon: Play, title: "Run it", text: "Start a run with one click. Each run uses wallet credits, and new accounts start with free credits." },
];

export default function About() {
  return (
    <div className="min-h-screen bg-flowdark text-flowdark-text">
      <Navbar />
      <main className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
        <section>
          <div className="mb-4 flex items-center gap-2">
            <Zap className="h-4 w-4 text-flowlime" />
            <span className="text-xs font-semibold uppercase tracking-widest text-flowlime">About FlowMart</span>
          </div>
          <h1 className="text-4xl font-bold text-slate-900 sm:text-5xl">Automation you can buy, set up and run in minutes</h1>
          <p className="mt-5 max-w-3xl text-base leading-7 text-flowdark-textSecondary">
            FlowMart is a marketplace for ready-to-use automation workflows. Instead of building automations from
            scratch, you pick one that does the job, connect your own apps, and run it. Each workflow is built and
            tested by our team before it is published.
          </p>
        </section>

        <section className="mt-14">
          <h2 className="text-2xl font-bold text-slate-900">How it works</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <div key={title} className="rounded-2xl border border-flowdark-border bg-white p-6">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-flowlime/10 text-flowlime"><Icon className="h-5 w-5" /></span>
                  <span className="text-xs font-semibold text-flowdark-muted">STEP {i + 1}</span>
                </div>
                <h3 className="mt-4 text-lg font-semibold text-slate-900">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-flowdark-textSecondary">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-14 grid gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-flowdark-border bg-white p-6">
            <ShieldCheck className="h-6 w-6 text-flowlime" />
            <h3 className="mt-4 text-lg font-semibold text-slate-900">Your accounts stay yours</h3>
            <p className="mt-2 text-sm leading-6 text-flowdark-textSecondary">
              Workflows run with the app accounts you connect, and you can remove that access at any time from the app's own settings.
              Payments are handled by Razorpay; FlowMart never sees your card details.
            </p>
          </div>
          <div className="rounded-2xl border border-flowdark-border bg-white p-6">
            <Coins className="h-6 w-6 text-flowlime" />
            <h3 className="mt-4 text-lg font-semibold text-slate-900">Simple credit pricing</h3>
            <p className="mt-2 text-sm leading-6 text-flowdark-textSecondary">
              You buy a workflow once, then pay per run with credits. Top up from your wallet whenever you need more.
            </p>
          </div>
        </section>

        <section className="mt-14 flex flex-col items-start justify-between gap-5 rounded-2xl border border-flowdark-border bg-flowdark-surface p-8 md:flex-row md:items-center">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Ready to automate?</h2>
            <p className="mt-2 text-sm text-flowdark-textSecondary">Have a question first? We are happy to help.</p>
          </div>
          <div className="flex gap-3">
            <Link to="/browse" className="inline-flex items-center gap-2 rounded-xl bg-flowlime px-5 py-3 text-sm font-semibold text-white hover:bg-flowlime-hover">Browse workflows <ArrowRight className="h-4 w-4" /></Link>
            <Link to="/contact" className="inline-flex items-center gap-2 rounded-xl border border-flowdark-border px-5 py-3 text-sm font-semibold text-slate-900 hover:border-flowlime hover:text-flowlime">Contact us</Link>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
