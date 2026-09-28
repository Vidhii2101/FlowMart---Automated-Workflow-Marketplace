import { Search, SlidersHorizontal } from "lucide-react";
import Navbar from "../Components/Navbar";
import { Link } from "react-router-dom";

export default function Browse() {
  return (
    <div className="min-h-screen bg-flowdark text-flowdark-text">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">

        {/* Heading */}
        <div className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-flowlime mb-2">
            Marketplace
          </p>

          <h1 className="text-3xl sm:text-4xl font-bold text-white">
            Browse <span className="text-flowlime">Workflows</span>
          </h1>

          <p className="mt-3 text-sm text-flowdark-textSecondary">
            Discover ready-to-use automation workflows for your everyday tasks.
          </p>
        </div>

        {/* Search + Filter */}
        <div className="flex flex-col md:flex-row gap-3 mb-8">

          <div className="flex-1 flex items-center bg-flowdark-card border border-flowdark-border rounded-xl px-3">
            <Search className="w-5 h-5 text-flowdark-muted" />

            <input
              type="text"
              placeholder="Search automation workflows..."
              className="flex-1 bg-transparent outline-none border-none px-3 py-3 text-sm text-white placeholder:text-flowdark-muted"
            />
          </div>

          <button className="flex items-center justify-center gap-2 px-5 py-3 bg-flowdark-card border border-flowdark-border rounded-xl text-sm text-white hover:border-flowlime/50 transition-colors">
            <SlidersHorizontal className="w-4 h-4" />
            Filters
          </button>

          <select className="bg-flowdark-card border border-flowdark-border rounded-xl px-4 py-3 text-sm text-white outline-none">
            <option>Sort by: Latest</option>
            <option>Price: Low to High</option>
            <option>Price: High to Low</option>
          </select>

        </div>

        {/* Workflow Cards */}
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

          <WorkflowCard
            title="Website Visitor Registration"
            description="Send a welcome email automatically when a visitor registers."
            category="Marketing"
            price="$10"
            icon="W"
          />

          <WorkflowCard
            title="Website Lead Notification"
            description="Notify the business owner when a new enquiry is submitted."
            category="Lead Management"
            price="$11"
            icon="L"
          />

          <WorkflowCard
            title="Email Notification Workflow"
            description="Automatically send notifications for important events."
            category="Communication"
            price="$8"
            icon="E"
          />

        </div>

      </main>
    </div>
  );
}

function WorkflowCard({ title, description, category, price, icon }) {
  return (
    <div className="group bg-flowdark-card border border-flowdark-border hover:border-flowlime/40 rounded-xl overflow-hidden transition-all hover:bg-flowdark-cardHover">

      <div className="h-36 bg-gradient-to-br from-flowdark-border to-flowdark-surface flex items-center justify-center">
        <div className="w-14 h-14 rounded-2xl bg-flowlime/10 border border-flowlime/20 flex items-center justify-center text-xl font-bold text-flowlime">
          {icon}
        </div>
      </div>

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
        Learn More →
        </Link>

      </div>
    </div>
  );
}