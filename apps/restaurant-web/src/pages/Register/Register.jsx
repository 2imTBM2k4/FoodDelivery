import React, { useCallback, useState, useContext } from "react";
import { AuthContext } from "../../context/AuthContext";
import TurnstileWidget from "../../components/auth/TurnstileWidget";
import { Link, useNavigate } from "react-router-dom";
import { notificationService } from "@food-delivery/web-ui/utils/toast";
import "./Register.css";

const Register = () => {
  const [formData, setFormData] = useState({
    name: "", // ThÃªm field: TÃªn chá»§ sá»Ÿ há»¯u (owner name)
    restaurantName: "",
    address: "",
    phone: "",
    email: "",
    password: "",
  });
  const { register } = useContext(AuthContext);
  const navigate = useNavigate();
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  const handleTurnstileError = useCallback(() => {
    setTurnstileToken("");
  }, []);

  const handleTurnstileExpired = useCallback(() => {
    setTurnstileToken("");
  }, []);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!turnstileToken) {
      notificationService.error(
        "KhÃ´ng thá»ƒ Ä‘Äƒng kÃ½",
        "Vui lÃ²ng hoÃ n táº¥t bÆ°á»›c xÃ¡c minh báº£o máº­t.",
        { audience: "restaurant", priority: "high", key: "restaurant-register-captcha-required" }
      );
      return;
    }

    try {
      const registerData = { ...formData, role: "restaurant_owner" };
      const response = await register(registerData, turnstileToken);

      if (response && response.success) {
        notificationService.success(
          "ÄÄƒng kÃ½ thÃ nh cÃ´ng!",
          "Vui lÃ²ng Ä‘Äƒng nháº­p Ä‘á»ƒ báº¯t Ä‘áº§u thiáº¿t láº­p nhÃ  hÃ ng.",
          { audience: "restaurant" }
        );
        navigate("/login");
      } else {
        const errorMsg =
          response?.message || "ÄÄƒng kÃ½ khÃ´ng thÃ nh cÃ´ng. Vui lÃ²ng kiá»ƒm tra láº¡i thÃ´ng tin.";
        notificationService.error(
          "ÄÄƒng kÃ½ khÃ´ng thÃ nh cÃ´ng",
          errorMsg,
          {
            audience: "restaurant",
            priority: "high",
            key: "restaurant-register-api-error",
            actions: [{ label: "Thá»­ láº¡i", onClick: handleSubmit }],
          }
        );
      }
    } catch (error) {
      let message = "Lá»—i trong quÃ¡ trÃ¬nh Ä‘Äƒng kÃ½. Vui lÃ²ng thá»­ láº¡i sau.";
      if (error.message.includes("User already exists")) {
        message = "Email nÃ y Ä‘Ã£ Ä‘Æ°á»£c Ä‘Äƒng kÃ½. Vui lÃ²ng sá»­ dá»¥ng email khÃ¡c hoáº·c Ä‘Äƒng nháº­p.";
      } else if (error.message.includes("pending")) {
        message = "TÃ i khoáº£n Ä‘ang chá» duyá»‡t tá»« quáº£n trá»‹ viÃªn. Vui lÃ²ng Ä‘á»£i thÃ´ng bÃ¡o.";
      }
      notificationService.error(
        "ÄÄƒng kÃ½ khÃ´ng thÃ nh cÃ´ng",
        message,
        {
          audience: "restaurant",
          priority: "high",
          key: "restaurant-register-catch-error",
          actions: [{ label: "Thá»­ láº¡i", onClick: handleSubmit }],
        }
      );
    } finally {
      setTurnstileToken("");
      setTurnstileResetKey((current) => current + 1);
    }
  };

  return (
    <div className="register-container">
      <form className="register-form" onSubmit={handleSubmit}>
        <h2>Register Restaurant Account</h2>
        {/* ThÃªm input cho owner name */}
        <input
          type="text"
          name="name"
          placeholder="Owner Full Name"
          value={formData.name}
          onChange={handleChange}
          required
        />
        <input
          type="text"
          name="restaurantName"
          placeholder="Restaurant Name"
          value={formData.restaurantName}
          onChange={handleChange}
          required
        />
        <input
          type="text"
          name="address"
          placeholder="Address"
          value={formData.address}
          onChange={handleChange}
          required
        />
        <input
          type="tel"
          name="phone"
          placeholder="Phone Number"
          value={formData.phone}
          onChange={handleChange}
          required
        />
        <input
          type="email"
          name="email"
          placeholder="Email"
          value={formData.email}
          onChange={handleChange}
          required
        />
        <input
          type="password"
          name="password"
          placeholder="Password (min 8 chars)"
          value={formData.password}
          onChange={handleChange}
          required
          minLength={8}
        />
        <TurnstileWidget
          action="register"
          onToken={setTurnstileToken}
          onExpired={handleTurnstileExpired}
          onError={handleTurnstileError}
          resetKey={turnstileResetKey}
        />
        <button type="submit" disabled={!turnstileToken}>Register</button>
        <p>
          Already have an account? <Link to="/login">Login here</Link>
        </p>
      </form>
    </div>
  );
};

export default Register;
