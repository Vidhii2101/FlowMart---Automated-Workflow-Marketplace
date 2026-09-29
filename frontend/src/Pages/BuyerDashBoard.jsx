import { Link } from "react-router-dom";
import Navbar from "../Components/Navbar";
import Footer from "../Components/Footer";

function BuyerDashboard() {
  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      <main className="max-w-7xl mx-auto px-6 py-12">
        {/* Welcome Section */}
        <div className="mb-10">
          <p className="text-sm font-medium text-gray-500 mb-2">
            Welcome back 👋
          </p>

          <h1 className="text-4xl font-bold text-gray-900">
            Your FlowMart Dashboard
          </h1>

          <p className="text-gray-500 mt-3 text-lg">
            Explore, purchase, and manage your automation workflows.
          </p>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          
          {/* Browse */}
          <div className="bg-white rounded-2xl border p-7 hover:shadow-md transition">
            <div className="w-12 h-12 bg-gray-100 rounded-xl flex items-center justify-center mb-5">
              🔍
            </div>

            <h2 className="text-xl font-semibold text-gray-900">
              Browse Workflows
            </h2>

            <p className="text-gray-500 mt-2 mb-6">
              Discover ready-made automation workflows for your needs.
            </p>

            <Link
              to="/browse"
              className="inline-flex items-center bg-black text-white px-5 py-2.5 rounded-lg hover:bg-gray-800 transition"
            >
              Explore Workflows →
            </Link>
          </div>

          {/* Orders */}
          <div className="bg-white rounded-2xl border p-7 hover:shadow-md transition">
            <div className="w-12 h-12 bg-gray-100 rounded-xl flex items-center justify-center mb-5">
              📦
            </div>

            <h2 className="text-xl font-semibold text-gray-900">
              My Orders
            </h2>

            <p className="text-gray-500 mt-2 mb-6">
              View and manage the automation workflows you have purchased.
            </p>

            <button
              className="border border-gray-300 text-gray-700 px-5 py-2.5 rounded-lg hover:bg-gray-50 transition"
            >
              View Orders →
            </button>
          </div>

          {/* Profile */}
          <div className="bg-white rounded-2xl border p-7 hover:shadow-md transition">
            <div className="w-12 h-12 bg-gray-100 rounded-xl flex items-center justify-center mb-5">
              👤
            </div>

            <h2 className="text-xl font-semibold text-gray-900">
              My Profile
            </h2>

            <p className="text-gray-500 mt-2 mb-6">
              Manage your FlowMart account and personal information.
            </p>

            <button
              className="border border-gray-300 text-gray-700 px-5 py-2.5 rounded-lg hover:bg-gray-50 transition"
            >
              View Profile →
            </button>
          </div>
        </div>

        {/* Getting Started */}
        <div className="mt-10 bg-black text-white rounded-2xl p-8">
          <h2 className="text-2xl font-semibold">
            Ready to automate?
          </h2>

          <p className="text-gray-300 mt-2">
            Find a workflow and start automating your repetitive tasks.
          </p>

          <Link
            to="/browse"
            className="inline-block mt-6 bg-white text-black px-6 py-3 rounded-lg font-medium hover:bg-gray-100 transition"
          >
            Browse Workflows
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default BuyerDashboard;