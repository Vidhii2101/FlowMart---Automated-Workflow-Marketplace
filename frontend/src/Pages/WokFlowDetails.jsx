import { ArrowLeft, CheckCircle, ShoppingCart } from "lucide-react";
import { Link } from "react-router-dom";
import Navbar from "../Components/Navbar";

export default function WorkflowDetails() {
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
                Gmail to Google Drive
              </h1>

              <p className="mt-4 text-sm leading-7 text-flowdark-textSecondary">
                Automatically save email attachments from Gmail to a selected
                Google Drive folder. This workflow helps reduce repetitive
                manual file-saving tasks.
              </p>

              {/* How it works */}
              <div className="mt-8">
                <h2 className="text-xl font-bold text-white mb-4">
                  How It Works
                </h2>

                <div className="space-y-3">

                  <Step
                    number="1"
                    text="A new email arrives in your Gmail account."
                  />

                  <Step
                    number="2"
                    text="The workflow checks the email for attachments."
                  />

                  <Step
                    number="3"
                    text="The attachment is automatically saved to Google Drive."
                  />

                </div>
              </div>

              {/* Included */}
              <div className="mt-8">
                <h2 className="text-xl font-bold text-white mb-4">
                  What's Included
                </h2>

                <div className="space-y-3">
                  <Feature text="Ready-to-use automation workflow" />
                  <Feature text="Gmail integration" />
                  <Feature text="Google Drive integration" />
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
                $9
              </div>

              <p className="text-xs text-flowdark-muted mt-2">
                One-time purchase
              </p>

              <button className="w-full mt-6 h-10 bg-flowlime hover:bg-flowlime-hover text-flowdark rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-colors">
                <ShoppingCart className="w-4 h-4" />
                Purchase Workflow
              </button>

              <div className="border-t border-flowdark-border mt-6 pt-5">
                <p className="text-xs text-flowdark-textSecondary">
                  After purchase, this workflow will be available in your
                  account under My Purchases.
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