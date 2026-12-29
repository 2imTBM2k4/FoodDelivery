import React, { useState, useContext } from "react";
import "./Login.css";
import { notificationService } from "@food-delivery/web-ui/utils/toast";
import { AuthContext } from "../../context/AuthContext";

const Login = () => {
  const { login } = useContext(AuthContext);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const onSubmit = async (event) => {
    event.preventDefault();
    if (loading) return;
    setLoading(true);

    try {
      await login(email, password);
      setLoading(false);
    } catch (error) {
      notificationService.error(
        "ÄÄƒng nháº­p khÃ´ng thÃ nh cÃ´ng",
        error.message || "TÃ i khoáº£n hoáº·c máº­t kháº©u khÃ´ng chÃ­nh xÃ¡c. Vui lÃ²ng thá»­ láº¡i.",
        {
          audience: "admin",
          priority: "high",
          key: "admin-login-failed",
          actions: [{ label: "Thá»­ láº¡i", onClick: onSubmit }],
        }
      );
      setLoading(false);
    }
  };

  return (
    <div className="login">
      <form onSubmit={onSubmit} className="login-form">
        <h2>Admin Login</h2>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          required
          disabled={loading}
        />
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          required
          disabled={loading}
        />
        <button type="submit" className="login-btn" disabled={loading}>
          {loading ? "Logging in..." : "Login"}
        </button>
      </form>
    </div>
  );
};

export default Login;
