import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import {
  HandCoins,
  RefreshCw,
  Search,
  CheckCircle2,
  XCircle,
  Clock3,
  Landmark,
  Copy,
  Check,
  Eye,
  X,
  User,
  Building2,
  Calendar,
} from "lucide-react";
import { notificationService } from "@food-delivery/web-ui/utils/toast";
import "./Refunds.css";

const money = (value) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(value || 0);

const date = (value) => (value ? new Date(value).toLocaleString("vi-VN") : "â€”");

const copyToClipboard = async (text, label) => {
  try {
    await navigator.clipboard.writeText(String(text));
    notificationService.success(`ÄÃ£ sao chÃ©p ${label}!`, undefined, { audience: "admin" });
  } catch {
    notificationService.warning(
      "KhÃ´ng thá»ƒ sao chÃ©p",
      `KhÃ´ng thá»ƒ sao chÃ©p ${label} vÃ o khay nhá»› táº¡m.`,
      { audience: "admin", key: "copy-clipboard-failure" }
    );
  }
};

const STATUS_CONFIG = {
  requested: {
    label: "Chá» xá»­ lÃ½",
    className: "status-requested",
    icon: Clock3,
  },
  paid: {
    label: "ÄÃ£ hoÃ n tiá»n",
    className: "status-paid",
    icon: CheckCircle2,
  },
  rejected: {
    label: "ÄÃ£ tá»« chá»‘i",
    className: "status-rejected",
    icon: XCircle,
  },
};

/* ============================================================
   Dialog Xá»­ lÃ½ HoÃ n tiá»n (Pending / Requested)
   ============================================================ */
const RefundDialog = ({ refund, payoutDetails, onClose, onComplete }) => {
  const [mode, setMode] = useState("paid");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [copiedAcc, setCopiedAcc] = useState(false);
  const [copiedAmount, setCopiedAmount] = useState(false);

  const handleCopyAcc = () => {
    copyToClipboard(payoutDetails.accountNumber, "sá»‘ tÃ i khoáº£n");
    setCopiedAcc(true);
    setTimeout(() => setCopiedAcc(false), 2000);
  };

  const handleCopyAmount = () => {
    copyToClipboard(refund.amount, "sá»‘ tiá»n");
    setCopiedAmount(true);
    setTimeout(() => setCopiedAmount(false), 2000);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (mode === "paid" && !reference.trim()) {
      notificationService.warning(
        "Thiáº¿u mÃ£ giao dá»‹ch",
        "Vui lÃ²ng nháº­p mÃ£ giao dá»‹ch chuyá»ƒn khoáº£n ngÃ¢n hÃ ng.",
        { audience: "admin", key: `refund-ref-missing-${refund._id}` }
      );
      return;
    }
    if (mode === "rejected" && !note.trim()) {
      notificationService.warning(
        "Thiáº¿u lÃ½ do tá»« chá»‘i",
        "Vui lÃ²ng nháº­p lÃ½ do tá»« chá»‘i Ä‘á»ƒ pháº£n há»“i khÃ¡ch hÃ ng.",
        { audience: "admin", key: `refund-reject-reason-missing-${refund._id}` }
      );
      return;
    }
    setSaving(true);
    try {
      await onComplete(refund._id, mode, {
        transferReference: reference.trim(),
        adminNote: note.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const orderCode = refund.order?.orderCode || (refund.order?._id ? refund.order._id.slice(-8).toUpperCase() : "â€”");

  return createPortal(
    <div className="refund-dialog-backdrop" onMouseDown={onClose} role="presentation">
      <section
        className="refund-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="refund-dialog-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        {/* Modal Header */}
        <header className="dialog-header">
          <div className="dialog-title-box">
            <span className="dialog-badge-icon">
              <HandCoins size={18} />
            </span>
            <div>
              <div className="dialog-kicker">HoÃ n tiá»n thá»§ cÃ´ng PayOS</div>
              <h2 id="refund-dialog-title">Xá»­ lÃ½ yÃªu cáº§u #{orderCode}</h2>
            </div>
          </div>
          <button
            type="button"
            className="dialog-close-btn"
            onClick={onClose}
            aria-label="ÄÃ³ng"
          >
            <X size={18} />
          </button>
        </header>

        {/* Visual Bank Preview Card */}
        <div className="dialog-bank-card">
          <div className="bank-card-top">
            <div className="bank-brand">
              <Landmark size={20} className="bank-icon" />
              <span className="bank-name">{payoutDetails.bankName || "NgÃ¢n hÃ ng"}</span>
            </div>
            <span className="bank-card-tag">TÃ i khoáº£n thá»¥ hÆ°á»Ÿng</span>
          </div>

          <div className="bank-card-acc-row">
            <div className="bank-acc-info">
              <span className="bank-acc-label">Sá»‘ tÃ i khoáº£n</span>
              <span className="bank-acc-number">{payoutDetails.accountNumber}</span>
            </div>
            <button
              type="button"
              className={`btn-copy-acc ${copiedAcc ? "copied" : ""}`}
              onClick={handleCopyAcc}
              title="Sao chÃ©p sá»‘ tÃ i khoáº£n"
            >
              {copiedAcc ? <Check size={14} /> : <Copy size={14} />}
              <span>{copiedAcc ? "ÄÃ£ chÃ©p" : "Sao chÃ©p"}</span>
            </button>
          </div>

          <div className="bank-card-holder-row">
            <div>
              <span className="bank-acc-label">Chá»§ tÃ i khoáº£n</span>
              <span className="bank-holder-name">
                {payoutDetails.accountHolder?.toUpperCase()}
              </span>
            </div>
            <div className="bank-amount-box">
              <span className="bank-acc-label">Sá»‘ tiá»n cáº§n chuyá»ƒn</span>
              <div className="bank-amount-row">
                <span className="bank-amount-val">{money(refund.amount)}</span>
                <button
                  type="button"
                  className={`btn-copy-amount ${copiedAmount ? "copied" : ""}`}
                  onClick={handleCopyAmount}
                  title="Sao chÃ©p sá»‘ tiá»n Ä‘á»ƒ chuyá»ƒn khoáº£n"
                >
                  {copiedAmount ? <Check size={12} /> : <Copy size={12} />}
                </button>
              </div>
            </div>
          </div>

          <div className="bank-card-reason">
            <span className="reason-label">LÃ½ do há»§y Ä‘Æ¡n:</span>
            <span className="reason-text">"{refund.reason}"</span>
          </div>
        </div>

        {/* Customer & Order Metadata Strip */}
        <div className="dialog-meta-strip">
          <div className="meta-item">
            <User size={14} />
            <span>
              KhÃ¡ch hÃ ng: <strong>{refund.customer?.name || "â€”"}</strong>
            </span>
          </div>
          <div className="meta-item">
            <Calendar size={14} />
            <span>
              YÃªu cáº§u lÃºc: <strong>{date(refund.createdAt)}</strong>
            </span>
          </div>
        </div>

        {/* Action Choice & Form */}
        <form onSubmit={submit} className="dialog-form">
          <div className="form-action-group">
            <label className="form-action-label">HÃ nh Ä‘á»™ng xá»­ lÃ½ *</label>
            <div className="segmented-action-picker">
              <button
                type="button"
                className={`action-pill-btn approve ${mode === "paid" ? "active" : ""}`}
                onClick={() => setMode("paid")}
              >
                <CheckCircle2 size={16} />
                <div>
                  <strong>XÃ¡c nháº­n Ä‘Ã£ chuyá»ƒn tiá»n</strong>
                  <small>ÄÃ£ gá»­i tiá»n qua Internet Banking</small>
                </div>
              </button>

              <button
                type="button"
                className={`action-pill-btn reject ${mode === "rejected" ? "active" : ""}`}
                onClick={() => setMode("rejected")}
              >
                <XCircle size={16} />
                <div>
                  <strong>Tá»« chá»‘i hoÃ n tiá»n</strong>
                  <small>ThÃ´ng tin sai hoáº·c khÃ´ng há»£p lá»‡</small>
                </div>
              </button>
            </div>
          </div>

          {mode === "paid" ? (
            <div className="form-fields-wrap">
              <div className="form-group">
                <label htmlFor="ref-input">
                  MÃ£ giao dá»‹ch chuyá»ƒn khoáº£n ngÃ¢n hÃ ng (FT/Trace code) *
                </label>
                <input
                  id="ref-input"
                  className="dialog-input"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="VD: FT2409158372648 hoáº·c MB9928374..."
                  required
                  autoFocus
                />
                <span className="field-hint">
                  Nháº­p mÃ£ tham chiáº¿u tá»« biÃªn lai ngÃ¢n hÃ ng Ä‘á»ƒ khÃ¡ch hÃ ng vÃ  káº¿ toÃ¡n Ä‘á»‘i soÃ¡t.
                </span>
              </div>

              <div className="form-group">
                <label htmlFor="note-input">Ghi chÃº ná»™i bá»™ (tuá»³ chá»n)</label>
                <textarea
                  id="note-input"
                  className="dialog-textarea"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ghi chÃº thÃªm náº¿u cÃ³..."
                  rows={2}
                />
              </div>
            </div>
          ) : (
            <div className="form-fields-wrap">
              <div className="form-group">
                <label htmlFor="reject-reason">LÃ½ do tá»« chá»‘i hoÃ n tiá»n *</label>
                <textarea
                  id="reject-reason"
                  className="dialog-textarea"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Nháº­p lÃ½ do tá»« chá»‘i Ä‘á»ƒ pháº£n há»“i cho khÃ¡ch hÃ ng..."
                  required
                  rows={3}
                  autoFocus
                />
                <span className="field-hint">
                  LÃ½ do nÃ y sáº½ Ä‘Æ°á»£c ghi nháº­n vÃ o lá»‹ch sá»­ Ä‘Æ¡n hÃ ng cá»§a khÃ¡ch.
                </span>
              </div>
            </div>
          )}

          {/* Dialog Footer */}
          <footer className="dialog-footer">
            <button
              type="button"
              className="btn-dialog-cancel"
              onClick={onClose}
              disabled={saving}
            >
              Há»§y bá»
            </button>
            <button
              type="submit"
              className={`btn-dialog-submit ${mode === "rejected" ? "danger" : "primary"}`}
              disabled={saving}
            >
              {saving
                ? "Äang lÆ°u..."
                : mode === "paid"
                ? "XÃ¡c nháº­n Ä‘Ã£ hoÃ n tiá»n"
                : "Tá»« chá»‘i yÃªu cáº§u"}
            </button>
          </footer>
        </form>
      </section>
    </div>,
    document.body
  );
};

/* ============================================================
   Dialog Xem chi tiáº¿t Lá»‹ch sá»­ (Paid / Rejected)
   ============================================================ */
const DetailDialog = ({ refund, onClose }) => {
  const isPaid = refund.status === "paid";
  const orderCode = refund.order?._id
    ? refund.order._id.slice(-8).toUpperCase()
    : "â€”";

  return createPortal(
    <div className="refund-dialog-backdrop" onMouseDown={onClose} role="presentation">
      <section
        className="refund-dialog detail-dialog"
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="dialog-header">
          <div className="dialog-title-box">
            <span className={`dialog-badge-icon ${isPaid ? "paid" : "rejected"}`}>
              {isPaid ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
            </span>
            <div>
              <div className="dialog-kicker">Chi tiáº¿t xá»­ lÃ½ yÃªu cáº§u</div>
              <h2>ÄÆ¡n hÃ ng #{orderCode}</h2>
            </div>
          </div>
          <button type="button" className="dialog-close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        <div className="detail-dialog-content">
          <div className="detail-status-banner">
            <div className="status-banner-left">
              <span className="banner-title">Tráº¡ng thÃ¡i quyáº¿t Ä‘á»‹nh</span>
              <span className={`banner-status-tag ${isPaid ? "paid" : "rejected"}`}>
                {isPaid ? "ÄÃ£ chuyá»ƒn tiá»n hoÃ n" : "ÄÃ£ tá»« chá»‘i hoÃ n tiá»n"}
              </span>
            </div>
            <div className="status-banner-amount">
              <span className="banner-title">Sá»‘ tiá»n</span>
              <span className="banner-amount-value">{money(refund.amount)}</span>
            </div>
          </div>

          <div className="detail-info-grid">
            <div className="info-group">
              <span className="info-label">KhÃ¡ch hÃ ng</span>
              <span className="info-value">{refund.customer?.name || "â€”"}</span>
              {refund.customer?.phone && (
                <span className="info-sub">{refund.customer.phone}</span>
              )}
            </div>

            <div className="info-group">
              <span className="info-label">NgÃ¢n hÃ ng nháº­n</span>
              <span className="info-value">{refund.bank?.bankName || "â€”"}</span>
              <span className="info-sub">
                {refund.bank?.accountNumberLast4
                  ? `â€¢â€¢â€¢â€¢ ${refund.bank.accountNumberLast4}`
                  : "ChÆ°a lÆ°u"} Â· {refund.bank?.accountHolder}
              </span>
            </div>

            <div className="info-group">
              <span className="info-label">LÃ½ do yÃªu cáº§u</span>
              <span className="info-value reason-quote">"{refund.reason}"</span>
            </div>

            {isPaid && (
              <div className="info-group highlight">
                <span className="info-label">MÃ£ giao dá»‹ch chuyá»ƒn khoáº£n</span>
                <span className="info-value mono">
                  {refund.transferReference || "ChÆ°a ghi nháº­n mÃ£"}
                </span>
              </div>
            )}

            {refund.adminNote && (
              <div className="info-group">
                <span className="info-label">
                  {isPaid ? "Ghi chÃº admin" : "LÃ½ do tá»« chá»‘i cá»§a admin"}
                </span>
                <span className="info-value note-box">{refund.adminNote}</span>
              </div>
            )}

            <div className="info-group">
              <span className="info-label">NgÆ°á»i xá»­ lÃ½ & Thá»i gian</span>
              <span className="info-value">
                {refund.processedBy?.name || "Quáº£n trá»‹ viÃªn"}
              </span>
              <span className="info-sub">{date(refund.processedAt || refund.updatedAt)}</span>
            </div>
          </div>
        </div>

        <footer className="dialog-footer">
          <button type="button" className="btn-dialog-cancel" onClick={onClose}>
            ÄÃ³ng
          </button>
        </footer>
      </section>
    </div>,
    document.body
  );
};

/* ============================================================
   Component ChÃ­nh: Refunds
   ============================================================ */
const Refunds = ({ url }) => {
  const [refunds, setRefunds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("requested");
  const [searchQuery, setSearchQuery] = useState("");
  const [selected, setSelected] = useState(null);
  const [viewDetail, setViewDetail] = useState(null);
  const [openingId, setOpeningId] = useState("");

  const headers = () => ({
    Authorization: `Bearer ${localStorage.getItem("token")}`,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await axios.get(`${url}/api/refunds`, {
        headers: headers(),
      });
      setRefunds(response.data.data || []);
    } catch (error) {
      notificationService.error(
        "KhÃ´ng thá»ƒ táº£i danh sÃ¡ch hoÃ n tiá»n",
        error.response?.data?.message || "Vui lÃ²ng kiá»ƒm tra káº¿t ná»‘i máº¡ng vÃ  thá»­ láº¡i.",
        {
          audience: "admin",
          priority: "high",
          key: "refunds-admin-load",
          actions: [{ label: "Thá»­ láº¡i", onClick: load }],
        }
      );
    } finally {
      setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(() => {
    const pending = refunds.filter((r) => r.status === "requested");
    const paid = refunds.filter((r) => r.status === "paid");
    const rejected = refunds.filter((r) => r.status === "rejected");
    return {
      pendingCount: pending.length,
      pendingAmount: pending.reduce((sum, r) => sum + (r.amount || 0), 0),
      paidCount: paid.length,
      paidAmount: paid.reduce((sum, r) => sum + (r.amount || 0), 0),
      rejectedCount: rejected.length,
    };
  }, [refunds]);

  const filteredRefunds = useMemo(() => {
    return refunds.filter((refund) => {
      if (activeTab !== "all" && refund.status !== activeTab) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      const orderCode = (refund.order?.orderCode || refund.order?._id || "").toLowerCase();
      const customerName = refund.customer?.name ? refund.customer.name.toLowerCase() : "";
      const customerPhone = refund.customer?.phone ? refund.customer.phone.toLowerCase() : "";
      const bankName = refund.bank?.bankName ? refund.bank.bankName.toLowerCase() : "";
      const accountHolder = refund.bank?.accountHolder
        ? refund.bank.accountHolder.toLowerCase()
        : "";
      const reason = refund.reason ? refund.reason.toLowerCase() : "";
      const ref = refund.transferReference ? refund.transferReference.toLowerCase() : "";
      return (
        orderCode.includes(q) ||
        customerName.includes(q) ||
        customerPhone.includes(q) ||
        bankName.includes(q) ||
        accountHolder.includes(q) ||
        reason.includes(q) ||
        ref.includes(q)
      );
    });
  }, [refunds, activeTab, searchQuery]);

  const openRefund = async (refund) => {
    try {
      setOpeningId(refund._id);
      const response = await axios.get(
        `${url}/api/refunds/${refund._id}/payout-details`,
        { headers: headers() }
      );
      setSelected({ refund, payoutDetails: response.data.data });
    } catch (error) {
      notificationService.error(
        "KhÃ´ng thá»ƒ táº£i thÃ´ng tin chuyá»ƒn khoáº£n",
        error.response?.data?.message || "KhÃ´ng thá»ƒ táº£i thÃ´ng tin chuyá»ƒn khoáº£n hoÃ n tiá»n.",
        {
          audience: "admin",
          priority: "high",
          key: `refunds-payout-details-${refund._id}`,
          actions: [{ label: "Thá»­ láº¡i", onClick: () => openRefund(refund) }],
        }
      );
    } finally {
      setOpeningId("");
    }
  };

  const complete = async (id, mode, payload) => {
    try {
      await axios.post(
        `${url}/api/refunds/${id}/${mode === "paid" ? "mark-paid" : "reject"}`,
        mode === "paid" ? payload : { adminNote: payload.adminNote },
        { headers: headers() }
      );
      notificationService.success(
        mode === "paid"
          ? "ÄÃ£ xÃ¡c nháº­n hoÃ n tiá»n thÃ nh cÃ´ng."
          : "ÄÃ£ tá»« chá»‘i yÃªu cáº§u hoÃ n tiá»n.",
        `YÃªu cáº§u #${id.slice(-8).toUpperCase()} Ä‘Ã£ Ä‘Æ°á»£c cáº­p nháº­t.`,
        { audience: "admin" }
      );
      await load();
    } catch (error) {
      notificationService.error(
        "KhÃ´ng thá»ƒ cáº­p nháº­t yÃªu cáº§u hoÃ n tiá»n",
        error.response?.data?.message || "Lá»—i khi xá»­ lÃ½ hoÃ n tiá»n. Vui lÃ²ng thá»­ láº¡i.",
        {
          audience: "admin",
          priority: "high",
          key: `refunds-complete-${id}-${mode}`,
          actions: [{ label: "Thá»­ láº¡i", onClick: () => complete(id, mode, payload) }],
        }
      );
      throw error;
    }
  };

  return (
    <main className="refund-page">
      {/* Page Header */}
      <header className="refund-header-card">
        <div className="header-text-group">
          <div className="header-kicker">
            <HandCoins size={14} />
            <span>HoÃ n tiá»n thá»§ cÃ´ng Â· PayOS Gateway</span>
          </div>
          <h1>Duyá»‡t & Quáº£n lÃ½ hoÃ n tiá»n</h1>
          <p>
            Kiá»ƒm tra tÃ i khoáº£n thá»¥ hÆ°á»Ÿng, thá»±c hiá»‡n chuyá»ƒn tiá»n vÃ  xÃ¡c nháº­n mÃ£ giao dá»‹ch
            hoáº·c tá»« chá»‘i yÃªu cáº§u hoÃ n tiá»n.
          </p>
        </div>

        <button
          type="button"
          className="btn-refresh-refunds"
          onClick={load}
          disabled={loading}
          title="LÃ m má»›i danh sÃ¡ch"
        >
          <RefreshCw size={15} className={loading ? "spin-icon" : ""} />
          <span>LÃ m má»›i</span>
        </button>
      </header>

      {/* KPI Stats Grid */}
      <section className="refund-stats-grid">
        <article className="stat-card stat-pending">
          <div className="stat-card-icon pending">
            <Clock3 size={20} />
          </div>
          <div className="stat-card-body">
            <span className="stat-card-title">YÃªu cáº§u chá» xá»­ lÃ½</span>
            <div className="stat-card-number">{stats.pendingCount} Ä‘Æ¡n</div>
            <span className="stat-card-sub">
              Tá»•ng tiá»n: <strong>{money(stats.pendingAmount)}</strong>
            </span>
          </div>
        </article>

        <article className="stat-card stat-paid">
          <div className="stat-card-icon paid">
            <CheckCircle2 size={20} />
          </div>
          <div className="stat-card-body">
            <span className="stat-card-title">ÄÃ£ chuyá»ƒn tiá»n thÃ nh cÃ´ng</span>
            <div className="stat-card-number">{stats.paidCount} Ä‘Æ¡n</div>
            <span className="stat-card-sub">
              Tá»•ng tiá»n: <strong>{money(stats.paidAmount)}</strong>
            </span>
          </div>
        </article>

        <article className="stat-card stat-rejected">
          <div className="stat-card-icon rejected">
            <XCircle size={20} />
          </div>
          <div className="stat-card-body">
            <span className="stat-card-title">YÃªu cáº§u Ä‘Ã£ tá»« chá»‘i</span>
            <div className="stat-card-number">{stats.rejectedCount} Ä‘Æ¡n</div>
            <span className="stat-card-sub">ÄÆ¡n khÃ´ng Ä‘á»§ Ä‘iá»u kiá»‡n hoÃ n</span>
          </div>
        </article>
      </section>

      {/* Toolbar: Tabs & Search Input */}
      <section className="refund-toolbar">
        <div className="refund-tabs-list" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "requested"}
            className={`tab-btn ${activeTab === "requested" ? "active" : ""}`}
            onClick={() => setActiveTab("requested")}
          >
            <span>Chá» xá»­ lÃ½</span>
            {stats.pendingCount > 0 && (
              <span className="tab-count-badge warning">{stats.pendingCount}</span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "paid"}
            className={`tab-btn ${activeTab === "paid" ? "active" : ""}`}
            onClick={() => setActiveTab("paid")}
          >
            <span>ÄÃ£ hoÃ n tiá»n</span>
            <span className="tab-count-badge">{stats.paidCount}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "rejected"}
            className={`tab-btn ${activeTab === "rejected" ? "active" : ""}`}
            onClick={() => setActiveTab("rejected")}
          >
            <span>ÄÃ£ tá»« chá»‘i</span>
            <span className="tab-count-badge">{stats.rejectedCount}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "all"}
            className={`tab-btn ${activeTab === "all" ? "active" : ""}`}
            onClick={() => setActiveTab("all")}
          >
            <span>Táº¥t cáº£</span>
            <span className="tab-count-badge">{refunds.length}</span>
          </button>
        </div>

        <div className="refund-search-box">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            className="search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="TÃ¬m theo mÃ£ Ä‘Æ¡n, tÃªn khÃ¡ch, ngÃ¢n hÃ ng..."
          />
          {searchQuery && (
            <button
              type="button"
              className="search-clear-btn"
              onClick={() => setSearchQuery("")}
            >
              <X size={14} />
            </button>
          )}
        </div>
      </section>

      {/* Content List */}
      {loading ? (
        <section className="refund-loading-state">
          <div className="apple-spinner" />
          <p>Äang táº£i dá»¯ liá»‡u yÃªu cáº§u hoÃ n tiá»n...</p>
        </section>
      ) : filteredRefunds.length === 0 ? (
        <section className="refund-empty-state">
          <div className="empty-icon-box">
            <HandCoins size={36} />
          </div>
          <h3>KhÃ´ng tÃ¬m tháº¥y yÃªu cáº§u hoÃ n tiá»n</h3>
          <p>
            {searchQuery
              ? `KhÃ´ng cÃ³ káº¿t quáº£ nÃ o khá»›p vá»›i tá»« khÃ³a "${searchQuery}".`
              : activeTab === "requested"
              ? "Hiá»‡n khÃ´ng cÃ³ yÃªu cáº§u hoÃ n tiá»n nÃ o Ä‘ang chá» xá»­ lÃ½."
              : "KhÃ´ng cÃ³ dá»¯ liá»‡u trong má»¥c nÃ y."}
          </p>
          {searchQuery && (
            <button
              type="button"
              className="btn-clear-search"
              onClick={() => setSearchQuery("")}
            >
              XÃ³a tÃ¬m kiáº¿m
            </button>
          )}
        </section>
      ) : (
        <section className="refund-card-feed">
          {filteredRefunds.map((refund) => {
            const statusConfig = STATUS_CONFIG[refund.status] || STATUS_CONFIG.requested;
            const StatusIcon = statusConfig.icon;
            const isPending = refund.status === "requested";
            const orderCode = refund.order?.orderCode || (refund.order?._id ? refund.order._id.slice(-8).toUpperCase() : "â€”");

            return (
              <article key={refund._id} className="refund-item-card">
                {/* Order & Customer */}
                <div className="card-col col-order">
                  <div className="order-tag-row">
                    <span className="order-mono-code">#{orderCode}</span>
                    <span className="order-time">
                      <Clock3 size={12} />
                      {date(refund.createdAt)}
                    </span>
                  </div>

                  <div className="customer-info-row">
                    <div className="customer-avatar">
                      <User size={14} />
                    </div>
                    <div className="customer-text">
                      <strong className="customer-name">
                        {refund.customer?.name || "KhÃ¡ch hÃ ng"}
                      </strong>
                      <span className="customer-sub">
                        {refund.customer?.phone || refund.customer?.email || "ChÆ°a cÃ³ liÃªn há»‡"}
                      </span>
                    </div>
                  </div>

                  <div className="order-reason-preview" title={refund.reason}>
                    <span className="reason-label">LÃ½ do:</span>
                    <span className="reason-snippet">{refund.reason}</span>
                  </div>
                </div>

                {/* Bank Snapshot */}
                <div className="card-col col-bank">
                  <div className="bank-pill-badge">
                    <Building2 size={13} />
                    <span>{refund.bank?.bankName || "NgÃ¢n hÃ ng"}</span>
                  </div>
                  <div className="bank-account-text">
                    {refund.bank?.accountNumberLast4 ? (
                      <code>â€¢â€¢â€¢â€¢ {refund.bank.accountNumberLast4}</code>
                    ) : (
                      <code>â€¢â€¢â€¢â€¢ â€¢â€¢â€¢â€¢</code>
                    )}
                  </div>
                  <div className="bank-holder-text">
                    {refund.bank?.accountHolder || "ChÆ°a rÃµ chá»§ tháº»"}
                  </div>
                </div>

                {/* Amount & Status */}
                <div className="card-col col-amount">
                  <div className="amount-display">{money(refund.amount)}</div>
                  <div className={`status-pill ${statusConfig.className}`}>
                    <StatusIcon size={13} />
                    <span>{statusConfig.label}</span>
                  </div>
                  {refund.transferReference && (
                    <div className="ref-badge" title="MÃ£ giao dá»‹ch chuyá»ƒn khoáº£n">
                      Ref: {refund.transferReference}
                    </div>
                  )}
                </div>

                {/* Action CTA */}
                <div className="card-col col-action">
                  {isPending ? (
                    <button
                      type="button"
                      className="btn-process-action"
                      onClick={() => openRefund(refund)}
                      disabled={openingId === refund._id}
                    >
                      <HandCoins size={15} />
                      <span>{openingId === refund._id ? "Äang má»Ÿâ€¦" : "Xá»­ lÃ½ hoÃ n tiá»n"}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn-view-detail"
                      onClick={() => setViewDetail(refund)}
                    >
                      <Eye size={15} />
                      <span>Xem chi tiáº¿t</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Dialog Xá»­ lÃ½ hoÃ n tiá»n */}
      {selected && (
        <RefundDialog
          refund={selected.refund}
          payoutDetails={selected.payoutDetails}
          onClose={() => setSelected(null)}
          onComplete={complete}
        />
      )}

      {/* Dialog Xem chi tiáº¿t Ä‘Æ¡n Ä‘Ã£ xá»­ lÃ½ */}
      {viewDetail && (
        <DetailDialog refund={viewDetail} onClose={() => setViewDetail(null)} />
      )}
    </main>
  );
};

export default Refunds;
