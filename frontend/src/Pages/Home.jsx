import { Search, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import Navbar from "../Components/Navbar";
import Footer from "../Components/Footer";

export default function Home() {
  return (
    <div className="min-h-screen bg-flowdark text-flowdark-text">

      <Navbar />

      {/* HERO */}
      <section className="relative overflow-hidden">
  <div className="absolute left-1/2 top-20 -translate-x-1/2 w-[500px] h-[300px] rounded-full bg-flowlime/10 blur-[100px] pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 md:py-28">

          <div className="max-w-4xl mx-auto text-center">

            {/* Badge */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-flowlime/30 bg-flowlime/10 text-flowlime text-xs font-semibold mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-flowlime" />
              AUTOMATION WORKFLOW MARKETPLACE
            </div>

            {/* Heading */}
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-white leading-tight">

              Find Ready-to-Use

              <span className="block text-flowlime flow-text-glow">
                Automation Workflows
              </span>

            </h1>

            {/* Description */}
            <p className="mt-6 text-base sm:text-lg text-flowdark-textSecondary max-w-2xl mx-auto leading-relaxed">
              Discover powerful automation workflows that help you save time,
              reduce repetitive tasks, and get more done.
            </p>

            {/* Search */}
            <div className="max-w-2xl mx-auto mt-8">

              <div className="flex items-center bg-flowdark-card border border-flowdark-border rounded-xl p-2 focus-within:border-flowlime/50 transition-colors">

                <Search className="w-5 h-5 text-flowdark-muted ml-3" />

                <input
                  type="text"
                  placeholder="Search automation workflows..."
                  className="flex-1 bg-transparent border-none outline-none px-3 py-3 text-sm text-white placeholder:text-flowdark-muted"
                />

                <Link
                  to="/browse"
                  className="px-5 py-3 bg-flowlime hover:bg-flowlime-hover text-flowdark rounded-lg text-sm font-semibold flow-button"
                >
                  Search
                </Link>

              </div>

            </div>

            {/* Popular */}
            <div className="mt-5 flex flex-wrap justify-center items-center gap-2 text-xs">

              <span className="text-flowdark-muted mr-1">
                Popular:
              </span>

              {[
                "Gmail",
                "Google Drive",
                "WhatsApp",
                "Shopify",
              ].map((item) => (
                <Link
                  key={item}
                  to="/browse"
                  className="px-3 py-1.5 rounded-full bg-flowdark-surface border border-flowdark-border text-flowdark-textSecondary hover:border-flowlime/40 hover:text-flowlime transition-colors"
                >
                  {item}
                </Link>
              ))}

            </div>

          </div>
        </div>

      </section>

      {/* FEATURED WORKFLOWS */}
      <section className="border-t border-flowdark-border bg-flowdark-surface">

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">

          <div className="flex items-end justify-between mb-8">

            <div>

              <p className="text-xs font-semibold uppercase tracking-widest text-flowlime mb-2">
                Explore
              </p>

              <h2 className="text-2xl sm:text-3xl font-bold text-white">
                Featured Workflows
              </h2>

            </div>

            <Link
              to="/browse"
              className="hidden sm:flex items-center gap-2 text-sm font-medium text-flowlime hover:text-flowlime-hover"
            >
              View All
              <ArrowRight className="w-4 h-4" />
            </Link>

          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">

            <WorkflowCard
              title="Gmail to Google Drive"
              description="Automatically save email attachments to your Google Drive."
              category="Productivity"
              price="$9"
              icon="G"
            />

            <WorkflowCard
              title="Google Forms to Sheets"
              description="Store form responses in Google Sheets automatically."
              category="Data Automation"
              price="$12"
              icon="F"
            />

            <WorkflowCard
              title="Shopify Order Notification"
              description="Send instant notifications when a new order arrives."
              category="E-commerce"
              price="$15"
              icon="S"
            />

          </div>

        </div>

      </section>

      <Footer />

    </div>
  );
}


function WorkflowCard({
  title,
  description,
  category,
  price,
  icon,
}) {
  return (
    <div className="group bg-flowdark-card border border-flowdark-border rounded-xl overflow-hidden flow-glow-hover">

      {/* Image / Icon Area */}
      <div className="h-40 bg-gradient-to-br from-flowdark-border to-flowdark-surface flex items-center justify-center">

        <div className="w-16 h-16 rounded-2xl bg-flowlime/10 border border-flowlime/20 flex items-center justify-center text-2xl font-bold text-flowlime">
          {icon}
        </div>

      </div>

      {/* Content */}
      <div className="p-5">

        <div className="flex items-center justify-between mb-3">

          <span className="text-[11px] font-semibold uppercase tracking-wider text-flowlime">
            {category}
          </span>

          <span className="text-sm font-bold text-flowlime">
            {price}
          </span>

        </div>

        <h3 className="text-lg font-semibold text-white group-hover:text-flowlime transition-colors">
          {title}
        </h3>

        <p className="mt-2 text-sm text-flowdark-textSecondary leading-relaxed">
          {description}
        </p>

        <Link
          to="/workflow/1"
          className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-white hover:text-flowlime"
        >
          Learn More
          <ArrowRight className="w-4 h-4" />
        </Link>

      </div>

    </div>
  );
}