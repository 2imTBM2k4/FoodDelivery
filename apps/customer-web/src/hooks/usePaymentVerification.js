import { useContext, useEffect, useRef, useState } from "react";
import { StoreContext } from "../context/store-context";
import { notificationService } from "@food-delivery/web-ui/utils/toast";
import { verifyPaymentStatus } from "../utils/paymentVerification";

/** Shares a cancellable manual check between the order list and order detail. */
export const usePaymentVerification = (onRefresh, scope = "orders") => {
  const { customerApi, token, loadCartData } = useContext(StoreContext);
  const [checkingOrderId, setCheckingOrderId] = useState(null);
  const active = useRef(null);
  const latest = useRef({ loadCartData, onRefresh });
  latest.current = { loadCartData, onRefresh };

  useEffect(() => {
    setCheckingOrderId(null);
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [customerApi, scope, token]);

  const checkPayment = async (orderId) => {
    if (active.current || !token) return;
    const controller = new AbortController();
    active.current = controller;
    setCheckingOrderId(orderId);
    try {
      const result = await verifyPaymentStatus({ api: customerApi, orderId, signal: controller.signal });
      if (result.success) {
        notificationService.success("ÄÃ£ xÃ¡c nháº­n thanh toÃ¡n", "Vui lÃ²ng xem tráº¡ng thÃ¡i xá»­ lÃ½ trong Ä‘Æ¡n hÃ ng.", { audience: "user", key: `payment-check-${orderId}` });
        await latest.current.loadCartData();
      } else {
        notificationService.info("ChÆ°a xÃ¡c nháº­n thanh toÃ¡n", result.code === "PAYMENT_CHECK_UNAVAILABLE"
          ? result.message
          : "Náº¿u Ä‘Ã£ chuyá»ƒn khoáº£n, vui lÃ²ng chá» rá»“i kiá»ƒm tra láº¡i. KhÃ´ng cáº§n thanh toÃ¡n láº¡i.", { audience: "user", key: `payment-check-${orderId}` });
      }
      if (!controller.signal.aborted) await latest.current.onRefresh();
    } catch (error) {
      if (!controller.signal.aborted) {
        notificationService.error("ChÆ°a thá»ƒ kiá»ƒm tra thanh toÃ¡n", error.response?.data?.message || "Vui lÃ²ng thá»­ láº¡i. KhÃ´ng thanh toÃ¡n láº¡i náº¿u Ä‘Ã£ chuyá»ƒn khoáº£n.", { audience: "user", key: `payment-check-${orderId}` });
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        setCheckingOrderId(null);
      }
    }
  };

  return { checkPayment, checkingOrderId };
};
