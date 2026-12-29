import { useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Star } from "lucide-react";
import { notificationService } from "@food-delivery/web-ui/utils/toast";
import { StoreContext } from "../../context/StoreContext";
import "./OrderReviewPrompt.css";

const targetLabel = (targetType) =>
  targetType === "shipper" ? "tÃ i xáº¿" : "mÃ³n Äƒn";

const OrderReviewPrompt = ({ order, onFlowChanged }) => {
  const { customerApi } = useContext(StoreContext);
  const [isOpen, setIsOpen] = useState(false);
  const [selectedRating, setSelectedRating] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const reviewFlow = order.reviewFlow;
  const nextTarget = reviewFlow?.nextTarget;
  const target = nextTarget || null;
  const totalSteps = reviewFlow?.targets?.filter((item) => item.status !== "not_applicable").length || 0;
  const currentStep = nextTarget
    ? reviewFlow.targets.findIndex((item) => item.targetId === nextTarget.targetId && item.targetType === nextTarget.targetType) + 1
    : 0;
  const [comment, setComment] = useState("");

  useEffect(() => {
    if (!nextTarget) setIsOpen(false);
  }, [nextTarget]);

  if (order.orderStatus !== "delivered" || !nextTarget || !target) return null;

  const submit = async (outcome) => {
    if (outcome === "rated" && selectedRating === 0) return;
    setIsSaving(true);
    try {
      const response = await customerApi.post(
        `/api/order-reviews/${order._id}/${nextTarget.targetType}/${nextTarget.targetId}`,
        {
          outcome,
          ...(outcome === "rated" && { rating: selectedRating }),
          ...(outcome === "rated" && nextTarget.targetType === "food" && { comment: comment.trim() }),
        }
      );
      const nextFlow = response.data.data.reviewFlow;
      onFlowChanged(order._id, nextFlow);
      setSelectedRating(0);
      setComment("");
      if (nextFlow.complete) {
        setIsOpen(false);
        notificationService.success("Cáº£m Æ¡n báº¡n Ä‘Ã£ pháº£n há»“i.", undefined, { audience: "user" });
      }
    } catch (error) {
      notificationService.error(
        "ChÆ°a thá»ƒ lÆ°u Ä‘Ã¡nh giÃ¡",
        error.response?.data?.message || "Vui lÃ²ng thá»­ gá»­i láº¡i Ä‘Ã¡nh giÃ¡ cá»§a báº¡n.",
        {
          audience: "user",
          priority: "high",
          persistent: true,
          duration: 0,
          key: `order-review-${order._id}-${nextTarget.targetId}`,
          actions: [{ label: "Thá»­ láº¡i", onClick: () => submit("rated") }],
        }
      );
    } finally {
      setIsSaving(false);
    }
  };

  const reviewDialog = isOpen
    ? createPortal(
      <div className="order-review-overlay" onClick={() => !isSaving && setIsOpen(false)}>
        <section
          className="order-review-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`review-title-${order._id}`}
          onClick={(event) => event.stopPropagation()}
        >
          <p className="order-review-step">
            BÆ°á»›c {currentStep}/{totalSteps}
          </p>
          <h3 id={`review-title-${order._id}`}>
            Báº¡n Ä‘Ã¡nh giÃ¡ {target.name || targetLabel(nextTarget.targetType)} tháº¿ nÃ o?
          </h3>
          <p className="order-review-help">Báº¡n chá»‰ cÃ³ thá»ƒ gá»­i hoáº·c bá» qua lá»±a chá»n nÃ y má»™t láº§n.</p>
          <div className="order-review-stars" role="group" aria-label="Chá»n sá»‘ sao tá»« 1 Ä‘áº¿n 5">
            {[1, 2, 3, 4, 5].map((rating) => (
              <button
                key={rating}
                type="button"
                className={rating <= selectedRating ? "selected" : ""}
                aria-label={`${rating} sao`}
                aria-pressed={rating === selectedRating}
                onClick={() => setSelectedRating(rating)}
                disabled={isSaving}
              >
                <Star size={30} fill="currentColor" aria-hidden="true" />
              </button>
            ))}
          </div>
          {nextTarget.targetType === "food" && (
            <label className="order-review-comment" htmlFor={`review-comment-${order._id}-${nextTarget.targetId}`}>
              <span>BÃ¬nh luáº­n vá» mÃ³n Äƒn (tuá»³ chá»n)</span>
              <textarea
                id={`review-comment-${order._id}-${nextTarget.targetId}`}
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                maxLength={500}
                rows={3}
                placeholder="Chia sáº» tráº£i nghiá»‡m cá»§a báº¡n vá» mÃ³n nÃ y"
                disabled={isSaving}
              />
            </label>
          )}
          <div className="order-review-actions">
            <button
              type="button"
              className="order-review-skip"
              onClick={() => submit("skipped")}
              disabled={isSaving}
            >
              Bá» qua
            </button>
            <button
              type="button"
              className="order-review-submit"
              onClick={() => submit("rated")}
              disabled={isSaving || selectedRating === 0}
            >
              {isSaving ? "Äang lÆ°uâ€¦" : "Gá»­i Ä‘Ã¡nh giÃ¡"}
            </button>
          </div>
        </section>
      </div>,
      document.body
    )
    : null;

  return (
    <>
      <section className="order-review-prompt" aria-label="ÄÃ¡nh giÃ¡ Ä‘Æ¡n hÃ ng">
        <div>
          <strong>ÄÆ¡n hÃ ng Ä‘Ã£ hoÃ n thÃ nh</strong>
          <p>HÃ£y Ä‘Ã¡nh giÃ¡ {targetLabel(nextTarget.targetType)} trÆ°á»›c khi chuyá»ƒn sang bÆ°á»›c tiáº¿p theo.</p>
        </div>
        <button type="button" className="order-review-open" onClick={() => setIsOpen(true)}>
          ÄÃ¡nh giÃ¡ ngay
        </button>
      </section>
      {reviewDialog}
    </>
  );
};

export default OrderReviewPrompt;
