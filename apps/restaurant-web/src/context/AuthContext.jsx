import React, { createContext, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { notificationService } from "@food-delivery/web-ui/utils/toast";

export const AuthContext = createContext();

// eslint-disable-next-line react-refresh/only-export-components
export const RESTAURANT_ROLES = [
  "restaurant_owner",
  "merchant_owner",
  "branch_manager",
];

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();
  const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:4000";

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      fetchUserInfo(token);
    } else {
      setIsLoading(false);
    }
  }, []);

  const fetchUserInfo = async (token) => {
    try {
      setIsLoading(true);
      const response = await fetch(`${apiUrl}/api/user/me`, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error(
            "User info endpoint not found - Check backend routes"
          );
        } else if (response.status === 401) {
          throw new Error("Unauthorized - Invalid token");
        } else {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
      }
      const contentType = response.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        throw new Error("Response not JSON - Likely server error page");
      }
      const data = await response.json();

      if (data.success) {
        // FIX: Handle fallback cho data.data.user, data.user, hoáº·c data.data trá»±c tiáº¿p lÃ  user object
        let fetchedUser = data.data?.user || data.user || data.data;
        if (!fetchedUser || !fetchedUser._id) {
          throw new Error("User data is missing in response");
        }

        if (!RESTAURANT_ROLES.includes(fetchedUser.role)) {
          throw new Error("TÃ i khoáº£n khÃ´ng cÃ³ quyá»n truy cáº­p giao diá»‡n NhÃ  hÃ ng.");
        }

        if (
          fetchedUser.restaurantId &&
          typeof fetchedUser.restaurantId === "object"
        ) {
          fetchedUser.restaurantId =
            fetchedUser.restaurantId._id || fetchedUser.restaurantId.toString();
        }

        // Fetch balance tÃ¹y role. Sau migration multi-branch, chá»§ quÃ¡n cÃ³ role
        // "merchant_owner"; váº«n giá»¯ "restaurant_owner" Ä‘á»ƒ tÆ°Æ¡ng thÃ­ch ngÆ°á»£c.
        const OWNER_ROLES = ["restaurant_owner", "merchant_owner"];
        if (fetchedUser.role === "admin") {
          fetchedUser.walletBalance = fetchedUser.balance || 0;
        } else if (OWNER_ROLES.includes(fetchedUser.role)) {
          let foundBalance = null;
          try {
            const balanceRes = await fetch(
              `${apiUrl}/api/restaurant-withdrawals/balance`,
              {
                method: "GET",
                headers: { Authorization: `Bearer ${token}` },
              }
            );
            if (balanceRes.ok) {
              const balanceJson = await balanceRes.json();
              foundBalance = balanceJson.data?.balance ?? balanceJson.balance ?? null;
            }
          } catch (e) {
            console.error("Fetch wallet balance error:", e);
          }

          if (fetchedUser.restaurantId) {
            try {
              const restaurantResponse = await fetch(
                `${apiUrl}/api/restaurant/${fetchedUser.restaurantId}`,
                {
                  method: "GET",
                  headers: { Authorization: `Bearer ${token}` },
                }
              );
              if (restaurantResponse.ok) {
                const restaurantData = await restaurantResponse.json();
                const restBalance =
                  restaurantData.data?.balance ?? restaurantData.balance;
                if (foundBalance === null && restBalance !== undefined) {
                  foundBalance = restBalance;
                }
                fetchedUser.restaurantImage =
                  restaurantData.data?.image || restaurantData.image || "";
              }
            } catch (e) {
              console.error("Fetch restaurant profile error:", e);
            }
          }
          fetchedUser.walletBalance = foundBalance ?? 0;
        } else {
          fetchedUser.walletBalance = 0;
        }

        setUser(fetchedUser);
        if (fetchedUser.restaurantId) {
          localStorage.setItem("restaurantId", fetchedUser.restaurantId);
        }
        return fetchedUser; // Return user Ä‘á»ƒ cÃ³ thá»ƒ check ngay
      } else {
        localStorage.removeItem("token");
        localStorage.removeItem("restaurantId");
        return null;
      }
    } catch (error) {
      console.error("Fetch user info error:", error);
      localStorage.removeItem("token");
      localStorage.removeItem("restaurantId");
      setUser(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (email, password, turnstileToken) => {
    try {
      setIsLoading(true);
      const response = await fetch(`${apiUrl}/api/user/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          portal: "restaurant",
          ...(turnstileToken && { turnstileToken }),
        }),
      });
      const data = await response.json();
      if (data.success) {
        const token = data.data?.token || data.token;
        const role = data.data?.role || data.role;
        if (!token) {
          throw new Error("Token missing in login response");
        }
        if (role && !RESTAURANT_ROLES.includes(role)) {
          notificationService.error(
            "ÄÄƒng nháº­p khÃ´ng thÃ nh cÃ´ng",
            "TÃ i khoáº£n khÃ´ng cÃ³ quyá»n truy cáº­p giao diá»‡n NhÃ  hÃ ng.",
            { audience: "restaurant", priority: "high", key: "restaurant-login-failed" }
          );
          localStorage.removeItem("token");
          localStorage.removeItem("restaurantId");
          setUser(null);
          return { success: false, message: "TÃ i khoáº£n khÃ´ng cÃ³ quyá»n truy cáº­p giao diá»‡n NhÃ  hÃ ng." };
        }
        localStorage.setItem("token", token);
        const fetchedUser = await fetchUserInfo(token);
        // Sá»¬A: Check user tá»« return value thay vÃ¬ state (vÃ¬ state update async)
        if (fetchedUser && fetchedUser._id) {
          // Delay navigation Ä‘á»ƒ toast ká»‹p hiá»ƒn thá»‹
          setTimeout(() => {
            navigate("/dashboard");
          }, 500);
        } else {
          notificationService.warning(
            "TÃ i khoáº£n chÆ°a Ä‘Æ°á»£c kÃ­ch hoáº¡t",
            "TÃ i khoáº£n nhÃ  hÃ ng cá»§a báº¡n Ä‘ang chá» quáº£n trá»‹ viÃªn phÃª duyá»‡t. Vui lÃ²ng quay láº¡i sau.",
            { audience: "restaurant", key: "restaurant-login-pending" }
          );
          localStorage.removeItem("token");
          localStorage.removeItem("restaurantId");
          setUser(null);
        }
        return { success: true };
      } else {
        const msg = data.message || "ÄÄƒng nháº­p khÃ´ng thÃ nh cÃ´ng";
        notificationService.error(
          "ÄÄƒng nháº­p khÃ´ng thÃ nh cÃ´ng",
          msg.includes("pending") ? "TÃ i khoáº£n nhÃ  hÃ ng cá»§a báº¡n Ä‘ang chá» quáº£n trá»‹ viÃªn duyá»‡t." : msg,
          { audience: "restaurant", priority: "high", key: "restaurant-login-failed" }
        );
        return {
          success: false,
          message: msg,
          captchaRequired: Boolean(data.captchaRequired),
        };
      }
    } catch (error) {
      console.error("Login error:", error);
      const errorMsg =
        error.message?.includes("quyá»n truy cáº­p")
          ? error.message
          : error.message?.includes("pending") || error.message?.includes("locked")
          ? "TÃ i khoáº£n nhÃ  hÃ ng Ä‘ang chá» duyá»‡t hoáº·c táº¡m khÃ³a."
          : error.message || "Lá»—i káº¿t ná»‘i trong quÃ¡ trÃ¬nh Ä‘Äƒng nháº­p. Vui lÃ²ng thá»­ láº¡i.";
      notificationService.error(
        "ÄÄƒng nháº­p khÃ´ng thÃ nh cÃ´ng",
        errorMsg,
        { audience: "restaurant", priority: "high", key: "restaurant-login-error" }
      );
      localStorage.removeItem("token");
      localStorage.removeItem("restaurantId");
      setUser(null);
      return { success: false, message: errorMsg };
    } finally {
      setIsLoading(false);
    }
  };
  const register = async (formData, turnstileToken) => {
    try {
      setIsLoading(true);
      const response = await fetch(`${apiUrl}/api/user/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          role: "restaurant_owner",
          turnstileToken,
        }),
      });
      const data = await response.json();
      if (data.success) {
        return data; // Success, khÃ´ng throw
      } else {
        // Sá»¬A: Throw vá»›i message cá»¥ thá»ƒ
        throw new Error(data.message || "Register failed");
      }
    } catch (error) {
      console.error("Register error:", error);
      // Sá»¬A: Re-throw vá»›i detail
      throw new Error(error.message || "Error during register");
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("restaurantId");
    setUser(null);
    setIsLoading(false);
    navigate("/login");
  };

  return (
    <AuthContext.Provider value={{ user, setUser, isLoading, login, register, logout, fetchUserInfo }}>
      {children}
    </AuthContext.Provider>
  );
};
