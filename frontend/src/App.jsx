import { BrowserRouter, Routes, Route } from "react-router-dom";

import Home from "./Pages/Home";
import Browse from "./Pages/Browse";
import Login from "./Pages/Login";
import Register from "./Pages/Register";
import ForgotPassword from "./Pages/ForgotPassword";
import WorkflowDetails from "./Pages/WokFlowDetails";

import BuyerDashboard from "./Pages/BuyerDashBoard";
import AdminDashboard from "./Pages/AdminDashboard";
import ProtectedRoute from "./Components/ProtectedRoute";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/browse" element={<Browse />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/workflow/:id" element={<WorkflowDetails />} />
        
        <Route path="/dashboard" element={
          <ProtectedRoute role="buyer">
      <BuyerDashboard />
    </ProtectedRoute>
  }
/>

<Route
  path="/admin/dashboard"
  element={
    <ProtectedRoute role="admin">
      <AdminDashboard />
    </ProtectedRoute>
  }
/>
      </Routes>
    </BrowserRouter>
  );
}

export default App;