import { BrowserRouter, Routes, Route } from "react-router-dom";

import Home from "./Pages/Home";
import Browse from "./Pages/Browse";
import Login from "./Pages/Login";
import Register from "./Pages/Register";
import ForgotPassword from "./Pages/ForgotPassword";
import About from "./Pages/About";
import VerifyEmail from "./Pages/VerifyEmail";
import ResetPassword from "./Pages/ResetPassword";
import Privacy from "./Pages/Privacy";
import Terms from "./Pages/Terms";
import RefundPolicy from "./Pages/RefundPolicy";
import Contact from "./Pages/Contact";
import AdminBuyers from "./Admin/Buyers";
import AdminOrders from "./Admin/Orders";
import AdminMessages from "./Admin/Messages";
import WorkflowDetails from "./Pages/WokFlowDetails";

import BuyerDashboard from "./Pages/BuyerDashBoard";
import AdminDashboard from "./Pages/AdminDashboard";
import { CategoriesPage, OrdersPage, ProfilePage } from "./Pages/BuyerSections";
import WalletPage from "./Pages/WalletPage";
import ProtectedRoute from "./Components/ProtectedRoute";
import WorkflowSetup from "./Admin/WorkflowSetup";
import OAuthCallback from "./Pages/OAuthCallback";
import MyWorkflows from "./Pages/MyWorkflows";
import RunWorkflow from "./Pages/RunWorkflow";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/browse" element={<Browse />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/about" element={<About />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/refund-policy" element={<RefundPolicy />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/workflow/:id" element={<ProtectedRoute><WorkflowDetails /></ProtectedRoute>} />
        
        <Route path="/dashboard" element={
          <ProtectedRoute role="buyer">
      <BuyerDashboard />
    </ProtectedRoute>
  }
/>
        <Route path="/categories" element={<ProtectedRoute role="buyer"><CategoriesPage /></ProtectedRoute>} />
        <Route path="/my-workflows" element={<ProtectedRoute role="buyer"><MyWorkflows /></ProtectedRoute>} />
        <Route path="/my-workflows/:id" element={<ProtectedRoute role="buyer"><RunWorkflow /></ProtectedRoute>} />
        <Route path="/orders" element={<ProtectedRoute role="buyer"><OrdersPage /></ProtectedRoute>} />
        <Route path="/wallet" element={<ProtectedRoute role="buyer"><WalletPage /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute role="buyer"><ProfilePage /></ProtectedRoute>} />

<Route
  path="/admin/dashboard"
  element={
    <ProtectedRoute role="admin">
      <AdminDashboard />
    </ProtectedRoute>
  }
/>
<Route
  path="/admin/workflows/:id/setup"
  element={
    <ProtectedRoute role="admin">
      <WorkflowSetup />
    </ProtectedRoute>
  }
/>
        <Route path="/admin/buyers" element={<ProtectedRoute role="admin"><AdminBuyers /></ProtectedRoute>} />
        <Route path="/admin/orders" element={<ProtectedRoute role="admin"><AdminOrders /></ProtectedRoute>} />
        <Route path="/admin/messages" element={<ProtectedRoute role="admin"><AdminMessages /></ProtectedRoute>} />
        <Route path="/oauth/callback" element={<OAuthCallback />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
