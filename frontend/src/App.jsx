import { Routes, Route, Navigate } from "react-router-dom";
import Login from "./Pages/Login";
import Register from "./Pages/Register";
import BuyerDashBoard from "./Pages/BuyerDashBoard";
import AdminDashboard from "./Pages/AdminDashboard";

function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/Login" />} />
      <Route path="/Login" element={<Login />} />
      <Route path="/Register" element={<Register />} />
      <Route path="/buyer" element={<BuyerDashBoard />} />
      <Route path="/admin" element={<AdminDashboard/>}/>
    </Routes>
  );
}

export default App;