import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../Services/api";
function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleLogin = async (e) => {
    e.preventDefault();

    try {
      const response = await api.post("/auth/login", {
  email,
  password,
});

      alert(response.data.message);

      // Save JWT token
      localStorage.setItem(
        "access_token",
        response.data.access_token
      );

      localStorage.setItem("role", response.data.user.role);
      
      if (response.data.user.role === "admin") {
         navigate("/admin");
        } else {
          navigate("/buyer");
      }
      console.log("Logged in user:", response.data.user);
    } catch (error) {
      alert(error.response?.data?.detail || "Login failed");
    }
  };

  return (
    <div>
      <h2>FlowMart Login</h2>

      <form onSubmit={handleLogin}>
        <input
          type="email"
          placeholder="Enter Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <br /><br />

        <input
          type="password"
          placeholder="Enter Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <br /><br />

        <button type="submit">Login</button>
      </form>

      <p>
  Don't have an account? <Link to="/register">Register</Link>
</p>
    </div>
  );
}

export default Login;