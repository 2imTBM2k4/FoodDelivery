import { useEffect, useContext, useRef } from "react";
import "./Verify.css";
import { useNavigate, useSearchParams } from "react-router-dom";
import { StoreContext } from "../../context/store-context";
import { notificationService } from "@food-delivery/web-ui/utils/toast";
import { verifyPaymentStatus } from "../../utils/paymentVerification";

const Verify = () => {
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get("orderId");
  const { token, customerApi, loadCartData, isHydrated } = useContext(StoreContext);
  const refreshCart = useRef(loadCartData);
  refreshCart.current = loadCartData;
  const navigate = useNavigate();

  useEffect(() => {
    if (!isHydrated) return undefined;
    if (!orderId) {
      notificationService.error("ÄÆ¡n hÃ ng khÃ´ng há»£p lá»‡", "KhÃ´ng tÃ¬m tháº¥y thÃ´ng tin Ä‘Æ¡n hÃ ng cáº§n xÃ¡c thá»±c.", { audience: "user", key: "verify-order-invalid" });
      navigate("/", { replace: true });
      return undefined;
    }
    if (!token) {
      notificationService.warning("PhiÃªn Ä‘Äƒng nháº­p Ä‘Ã£ háº¿t háº¡n", "Vui lÃ²ng Ä‘Äƒng nháº­p láº¡i Ä‘á»ƒ xÃ¡c thá»±c thanh toÃ¡n Ä‘Æ¡n hÃ ng nÃ y.", { audience: "user", key: `verify-order-auth-${orderId}` });
      navigate("/", { replace: true });
      return undefined;
    }
    const controller = new AbortController();
    const verify = async () => {
      try {
        // Redirect parameters are not evidence of either payment or cancellation.
        const result = await verifyPaymentStatus({ api: customerApi, orderId, signal: controller.signal, attempts: 10 });
        if (result.success) {
          await refreshCart.current();
          if (controller.signal.aborted) return;
          notificationService.success("ÄÃ£ xÃ¡c nháº­n thanh toÃ¡n", "Vui lÃ²ng xem tráº¡ng thÃ¡i xá»­ lÃ½ trong Ä‘Æ¡n hÃ ng.", { audience: "user", key: `verify-paid-${orderId}` });
        } else {
          notificationService.info("ChÆ°a xÃ¡c nháº­n thanh toÃ¡n", result.code === "PAYMENT_CHECK_UNAVAILABLE"
            ? result.message
            : "Náº¿u Ä‘Ã£ chuyá»ƒn khoáº£n, hÃ£y báº¥m Kiá»ƒm tra thanh toÃ¡n trong Ä‘Æ¡n hÃ ng. KhÃ´ng cáº§n thanh toÃ¡n láº¡i.", { audience: "user", key: `verify-confirming-${orderId}` });
        }
        navigate("/myorders", { replace: true });
      } catch (error) {
        if (controller.signal.aborted) return;
        notificationService.error("ChÆ°a thá»ƒ kiá»ƒm tra thanh toÃ¡n", error.response?.data?.message || "Vui lÃ²ng kiá»ƒm tra láº¡i tá»« Ä‘Æ¡n hÃ ng. KhÃ´ng thanh toÃ¡n láº¡i náº¿u báº¡n Ä‘Ã£ chuyá»ƒn khoáº£n.", { audience: "user", key: `verify-order-failure-${orderId}` });
        navigate("/myorders", { replace: true });
      }
    };
    verify();
    return () => controller.abort();
  }, [customerApi, isHydrated, navigate, orderId, token]);

  return (
    <div className="verify" role="status" aria-live="polite">
      <div className="spinner"></div>
      <p className="verify-title">Äang xÃ¡c thá»±c thanh toÃ¡n...</p>
      <span className="verify-hint">Vui lÃ²ng chá» trong giÃ¢y lÃ¡t.</span>
    </div>
  );
};

export default Verify;
