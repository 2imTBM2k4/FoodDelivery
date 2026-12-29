import { useContext, useEffect, useState } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { StoreContext } from "../../context/StoreContext";
import { notificationService } from "@food-delivery/web-ui/utils/toast";
import axios from "axios";
import { CheckCircle, AlertTriangle, Loader2, ArrowRight, Mail, Home } from "lucide-react";
import "./VerifyEmail.css";

const VerifyEmail = () => {
  const { token: routeToken } = useParams();
  const [searchParams] = useSearchParams();
  const token = routeToken || searchParams.get("token");

  const { url, setShowLogin } = useContext(StoreContext);
  const navigate = useNavigate();

  const [status, setStatus] = useState("loading"); // "loading" | "success" | "error"
  const [message, setMessage] = useState("");
  const [resendEmail, setResendEmail] = useState("");
  const [resendLoading, setResendLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    let timer;
    if (resendCooldown > 0) {
      timer = setInterval(() => {
        setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    let isMounted = true;

    const performVerification = async () => {
      if (!token) {
        if (isMounted) {
          setStatus("error");
          setMessage("KhÃ´ng tÃ¬m tháº¥y mÃ£ xÃ¡c thá»±c. Vui lÃ²ng kiá»ƒm tra láº¡i liÃªn káº¿t trong email.");
        }
        return;
      }

      try {
        const response = await axios.post(`${url}/api/user/verify-email`, {
          token,
        });

        if (!isMounted) return;

        if (response.data.success) {
          setStatus("success");
          setMessage(
            response.data.message ||
              "TÃ i khoáº£n cá»§a báº¡n Ä‘Ã£ Ä‘Æ°á»£c kÃ­ch hoáº¡t thÃ nh cÃ´ng! Báº¡n cÃ³ thá»ƒ Ä‘Äƒng nháº­p ngay bÃ¢y giá»."
          );
        } else {
          setStatus("error");
          setMessage(
            response.data.message || "LiÃªn káº¿t kÃ­ch hoáº¡t khÃ´ng há»£p lá»‡ hoáº·c Ä‘Ã£ háº¿t háº¡n."
          );
        }
      } catch (err) {
        if (!isMounted) return;
        setStatus("error");
        setMessage(
          err?.response?.data?.message ||
            "LiÃªn káº¿t kÃ­ch hoáº¡t khÃ´ng há»£p lá»‡ hoáº·c Ä‘Ã£ háº¿t háº¡n. Vui lÃ²ng yÃªu cáº§u gá»­i láº¡i liÃªn káº¿t má»›i."
        );
      }
    };

    performVerification();

    return () => {
      isMounted = false;
    };
  }, [token, url]);

  const handleGoToLogin = () => {
    navigate("/");
    if (setShowLogin) {
      setShowLogin(true);
    }
  };

  const handleResend = async (e) => {
    e.preventDefault();
    if (!resendEmail) return;

    setResendLoading(true);
    try {
      const response = await axios.post(`${url}/api/user/resend-verification`, {
        email: resendEmail,
      });

      if (response.data.success) {
        setResendCooldown(60);
        notificationService.success(
          "ÄÃ£ gá»­i láº¡i email kÃ­ch hoáº¡t",
          response.data.message || "Vui lÃ²ng kiá»ƒm tra há»™p thÆ° Ä‘áº¿n cá»§a báº¡n.",
          { audience: "user" }
        );
      } else {
        notificationService.error(
          "KhÃ´ng thá»ƒ gá»­i láº¡i",
          response.data.message || "Vui lÃ²ng kiá»ƒm tra láº¡i Ä‘á»‹a chá»‰ email.",
          { audience: "user" }
        );
      }
    } catch (err) {
      notificationService.error(
        "KhÃ´ng thá»ƒ gá»­i email kÃ­ch hoáº¡t",
        err?.response?.data?.message || "ÄÃ£ xáº£y ra lá»—i khi gá»­i láº¡i email. Vui lÃ²ng thá»­ láº¡i sau.",
        { audience: "user" }
      );
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <div className="verify-email-page">
      <div className="verify-email-card">
        {status === "loading" && (
          <div className="verify-state-box">
            <div className="verify-loading-icon">
              <Loader2 size={44} className="spin-icon" />
            </div>
            <h1>Äang kÃ­ch hoáº¡t tÃ i khoáº£n</h1>
            <p className="verify-desc">
              Há»‡ thá»‘ng FoodDelivery Ä‘ang xÃ¡c thá»±c liÃªn káº¿t cá»§a báº¡n. Vui lÃ²ng chá» trong giÃ¢y lÃ¡t...
            </p>
          </div>
        )}

        {status === "success" && (
          <div className="verify-state-box">
            <div className="verify-success-icon">
              <CheckCircle size={44} />
            </div>
            <h1>KÃ­ch hoáº¡t thÃ nh cÃ´ng!</h1>
            <p className="verify-desc">{message}</p>
            <button className="verify-btn-primary" onClick={handleGoToLogin}>
              ÄÄƒng nháº­p ngay <ArrowRight size={18} />
            </button>
          </div>
        )}

        {status === "error" && (
          <div className="verify-state-box">
            <div className="verify-error-icon">
              <AlertTriangle size={44} />
            </div>
            <h1>KÃ­ch hoáº¡t khÃ´ng thÃ nh cÃ´ng</h1>
            <p className="verify-desc">{message}</p>

            <form onSubmit={handleResend} className="verify-resend-form">
              <p className="verify-resend-prompt">
                Nháº­p Ä‘á»‹a chá»‰ email cá»§a báº¡n Ä‘á»ƒ nháº­n liÃªn káº¿t kÃ­ch hoáº¡t má»›i:
              </p>
              <div className="verify-input-wrapper">
                <input
                  type="email"
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="verify-input"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={resendLoading || resendCooldown > 0}
                className="verify-btn-secondary"
              >
                {resendLoading ? (
                  <>
                    <Loader2 size={16} className="spin-icon" /> Äang gá»­i...
                  </>
                ) : resendCooldown > 0 ? (
                  `Gá»­i láº¡i sau (${resendCooldown}s)`
                ) : (
                  <>
                    <Mail size={16} /> Gá»­i láº¡i liÃªn káº¿t kÃ­ch hoáº¡t
                  </>
                )}
              </button>
            </form>

            <button className="verify-btn-link" onClick={() => navigate("/")}>
              <Home size={15} /> Quay vá» Trang chá»§
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default VerifyEmail;
