import { Navigate } from "react-router-dom";

export default function ProtectedRoute({ children, role }) {
  const token =
    localStorage.getItem("access_token") ||
    sessionStorage.getItem("access_token");

  const userData =
    localStorage.getItem("user") ||
    sessionStorage.getItem("user");

  if (!token || !userData) {
    return <Navigate to="/login" replace />;
  }

  const user = JSON.parse(userData);

  if (role && user.role !== role) {
    if (user.role === "admin") {
      return <Navigate to="/admin/dashboard" replace />;
    }

    return <Navigate to="/dashboard" replace />;
  }

  return children;
}