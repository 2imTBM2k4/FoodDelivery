import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import {
  Check,
  HandCoins,
  Landmark,
  RefreshCw,
  X,
  Store,
  Bike,
  Clock3,
  Copy,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Search,
  Eye,
} from "lucide-react";
import { notificationService } from "@food-delivery/web-ui/utils/toast";
import ConfirmModal from "@food-delivery/web-ui/components/ConfirmModal";
import "./Withdrawals.css";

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
  pending: {
    label: "Chá» duyá»‡t",
    className: "status-pending",
    icon: Clock3,
  },
  approved: {
    label: "ÄÃ£ duyá»‡t (Chá» chuyá»ƒn)",
    className: "status-approved",
    icon: Landmark,
  },
  paid: {
    label: "ÄÃ£ thanh toÃ¡n",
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
   Dialog ThÃ´ng tin nháº­n tiá»n & XÃ¡c nháº­n chuyá»ƒn khoáº£n
   ============================================================ */
const PayoutModal = ({ request, payoutDetails, onClose, onConfirmPaid, onReject }) => {
  const [reference, setReference] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [copiedAcc, setCopiedAcc] = useState(false);
  const [copiedAmount, setCopiedAmount] = useState(false);

  const isApproved = request.status === "approved";
  const isPaid = request.status === "paid";
  const reqCode = request._id.slice(-8).toUpperCase();
  const isShipper = request.actorType === "shipper";

  const handleCopyAcc = () => {
    copyToClipboard(payoutDetails.accountNumber, "sá»‘ tÃ i khoáº£n");
    setCopiedAcc(true);
    setTimeout(() => setCopiedAcc(false), 2000);
  };

  const handleCopyAmount = () => {
    copyToClipboard(request.amount, "sá»‘ tiá»n");
    setCopiedAmount(true);
    setTimeout(() => setCopiedAmount(false), 2000);
  };

  const handleConfirmPaid = async (e) => {
    e.preventDefault();
    if (!reference.trim()) {
      notificationService.warning(
        "Thiáº¿u mÃ£ giao dá»‹ch",
        "Vui lÃ²ng nháº­p mÃ£ giao dá»‹ch ngÃ¢n hÃ ng Ä‘á»ƒ Ä‘á»‘i soÃ¡t.",
        { audience: "admin", key: `withdrawal-reference-${request._id}` }
      );
      return;
    }
    setSubmitting(true);
    try {
      await onConfirmPaid(request, reference.trim());
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const [rejectConfirmOpen, setRejectConfirmOpen] = useState(false);

  const handleRejectClick = () => {
    setRejectConfirmOpen(true);
  };

  const doReject = async () => {
    setSubmitting(true);
    try {
      await onReject(request);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div className="withdrawal-modal-backdrop" onMouseDown={onClose} role="presentation">
      <section
        className="withdrawal-modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="payout-modal-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="modal-header">
          <div className="modal-title-wrap">
            <div className="modal-icon-badge">
              <Landmark size={18} />
            </div>
            <div>
              <div className="modal-kicker">Snapshot tÃ i khoáº£n nháº­n</div>
              <h2 id="payout-modal-title">
                YÃªu cáº§u rÃºt tiá»n #{reqCode}
              </h2>
            </div>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="ÄÃ³ng"
          >
            <X size={18} />
          </button>
        </header>

        {/* Visual Titanium Bank Card */}
        <div className="modal-bank-card">
          <div className="bank-card-header">
            <div className="bank-card-logo">
              <Landmark size={18} className="bank-card-icon" />
              <span className="bank-card-title">{payoutDetails.bankName}</span>
            </div>
            <span className="bank-actor-badge">
              {isShipper ? "TÃ i khoáº£n Shipper" : "TÃ i khoáº£n NhÃ  hÃ ng"}
            </span>
          </div>

          <div className="bank-card-acc-box">
            <span className="acc-label">Sá»‘ tÃ i khoáº£n thá»¥ hÆ°á»Ÿng</span>
            <div className="acc-number-row">
              <span className="acc-number-display">{payoutDetails.accountNumber}</span>
              <button
                type="button"
                className={`btn-copy-tag ${copiedAcc ? "copied" : ""}`}
                onClick={handleCopyAcc}
                title="Sao chÃ©p sá»‘ tÃ i khoáº£n"
              >
                {copiedAcc ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedAcc ? "ÄÃ£ chÃ©p" : "Sao chÃ©p"}</span>
              </button>
            </div>
          </div>

          <div className="bank-card-footer-row">
            <div className="holder-col">
              <span className="acc-label">Chá»§ tÃ i khoáº£n</span>
              <strong className="holder-name">
                {payoutDetails.accountHolder?.toUpperCase()}
              </strong>
            </div>

            <div className="amount-col">
              <span className="acc-label">Sá»‘ tiá»n cáº§n chuyá»ƒn</span>
              <div className="amount-action-row">
                <span className="amount-num">{money(request.amount)}</span>
                <button
                  type="button"
                  className={`btn-copy-icon-sm ${copiedAmount ? "copied" : ""}`}
                  onClick={handleCopyAmount}
                  title="Sao chÃ©p sá»‘ tiá»n Ä‘á»ƒ chuyá»ƒn khoáº£n"
                >
                  {copiedAmount ? <Check size={12} /> : <Copy size={12} />}
                </button>
              </div>
            </div>
          </div>

          <div className="bank-card-footnote">
            <AlertCircle size={13} />
            <span>
              Äá»‘i chiáº¿u chÃ­nh xÃ¡c thÃ´ng tin trÃªn trÆ°á»›c khi chuyá»ƒn. Thay Ä‘á»•i há»“ sÆ¡ sau thá»i Ä‘iá»ƒm nÃ y khÃ´ng áº£nh hÆ°á»Ÿng yÃªu cáº§u nÃ y.
            </span>
          </div>
        </div>

        {/* Form xÃ¡c nháº­n chuyá»ƒn khoáº£n (náº¿u status lÃ  approved) */}
        {isApproved && (
          <form onSubmit={handleConfirmPaid} className="modal-confirm-form">
            <div className="form-group">
              <label htmlFor="ref-code">
                MÃ£ giao dá»‹ch ngÃ¢n hÃ ng (Transaction Reference) *
              </label>
              <input
                id="ref-code"
                className="modal-input"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="VD: FT240915... hoáº·c MB99283..."
                required
                autoFocus
              />
              <span className="field-hint">
                Nháº­p mÃ£ tham chiáº¿u chuyá»ƒn khoáº£n Ä‘á»ƒ lÆ°u Ä‘á»‘i soÃ¡t vÃ  trá»« sá»‘ dÆ° khá»i vÃ­.
              </span>
            </div>

            <footer className="modal-actions-footer">
              <button
                type="button"
                className="btn-modal-reject"
                onClick={handleRejectClick}
                disabled={submitting}
              >
                <X size={15} />
                <span>Tá»« chá»‘i yÃªu cáº§u</span>
              </button>

              <div className="modal-right-buttons">
                <button
                  type="button"
                  className="btn-modal-cancel"
                  onClick={onClose}
                  disabled={submitting}
                >
                  ÄÃ³ng
                </button>
                <button
                  type="submit"
                  className="btn-modal-submit"
                  disabled={submitting}
                >
                  {submitting ? "Äang xá»­ lÃ½..." : "XÃ¡c nháº­n Ä‘Ã£ chuyá»ƒn tiá»n"}
                </button>
              </div>
            </footer>
          </form>
        )}

        {/* Xem thÃ´ng tin Ä‘Ã£ thanh toÃ¡n */}
        {isPaid && (
          <div className="modal-paid-summary">
            <div className="paid-summary-box">
              <CheckCircle2 size={18} className="paid-icon" />
              <div>
                <strong>ÄÃ£ thanh toÃ¡n thÃ nh cÃ´ng</strong>
                <span>MÃ£ giao dá»‹ch: <code>{request.bankTransactionReference || "â€”"}</code></span>
              </div>
            </div>
            <footer className="modal-actions-footer single-action">
              <button type="button" className="btn-modal-cancel" onClick={onClose}>
                ÄÃ³ng
              </button>
            </footer>
          </div>
        )}
        <ConfirmModal
          open={rejectConfirmOpen}
          title="Tá»« chá»‘i yÃªu cáº§u rÃºt tiá»n"
          message={`Tá»« chá»‘i yÃªu cáº§u rÃºt ${money(request.amount)}? Sá»‘ tiá»n giá»¯ chá»— sáº½ Ä‘Æ°á»£c giáº£i phÃ³ng vá» vÃ­.`}
          confirmText="Tá»« chá»‘i yÃªu cáº§u"
          cancelText="Quay láº¡i"
          danger
          isLoading={submitting}
          onClose={() => setRejectConfirmOpen(false)}
          onConfirm={doReject}
        />
      </section>
    </div>,
    document.body
  );
};

/* ============================================================
   Trang Quáº£n lÃ½ RÃºt tiá»n (Withdrawals)
   ============================================================ */
const Withdrawals = ({ url }) => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // State quáº£n lÃ½ Dialog
  const [activeDialogRequest, setActiveDialogRequest] = useState(null);
  const [activePayoutDetails, setActivePayoutDetails] = useState(null);
  const [detailsLoadingId, setDetailsLoadingId] = useState("");

  const headers = () => ({
    Authorization: `Bearer ${localStorage.getItem("token")}`,
  });

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const response = await axios.get(`${url}/api/withdrawals/admin`, {
        headers: headers(),
      });
      setRequests(response.data.data || []);
    } catch (error) {
      notificationService.error(
        "KhÃ´ng thá»ƒ táº£i yÃªu cáº§u rÃºt tiá»n",
        error.response?.data?.message || "Vui lÃ²ng kiá»ƒm tra káº¿t ná»‘i máº¡ng vÃ  thá»­ láº¡i.",
        {
          audience: "admin",
          priority: "high",
          key: "withdrawals-admin-load",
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

  // Má»Ÿ Dialog ThÃ´ng tin nháº­n tiá»n
  const openPayoutDialog = async (request) => {
    try {
      setDetailsLoadingId(request._id);
      const response = await axios.get(
        `${url}/api/withdrawals/${request._id}/payout-details`,
        { headers: headers() }
      );
      setActiveDialogRequest(request);
      setActivePayoutDetails(response.data.data);
    } catch (error) {
      notificationService.error(
        "KhÃ´ng thá»ƒ táº£i thÃ´ng tin chuyá»ƒn khoáº£n",
        error.response?.data?.message || "Vui lÃ²ng thá»­ láº¡i sau.",
        {
          audience: "admin",
          priority: "high",
          key: `withdrawals-payout-details-${request._id}`,
          actions: [{ label: "Thá»­ láº¡i", onClick: () => openPayoutDialog(request) }],
        }
      );
    } finally {
      setDetailsLoadingId("");
    }
  };

  const [rejectingItem, setRejectingItem] = useState(null);

  const executeAct = async (request, action, payload = {}) => {
    try {
      setSavingId(request._id);
      await axios.post(
        `${url}/api/withdrawals/${request._id}/${action}`,
        payload,
        { headers: headers() }
      );
      notificationService.success(
        action === "approved"
          ? "ÄÃ£ duyá»‡t yÃªu cáº§u rÃºt tiá»n thÃ nh cÃ´ng."
          : action === "paid"
          ? "ÄÃ£ xÃ¡c nháº­n chuyá»ƒn tiá»n vÃ  trá»« vÃ­."
          : "ÄÃ£ tá»« chá»‘i, sá»‘ tiá»n giá»¯ chá»— Ä‘Ã£ Ä‘Æ°á»£c giáº£i phÃ³ng.",
        `YÃªu cáº§u #${request._id.slice(-8).toUpperCase()} Ä‘Ã£ Ä‘Æ°á»£c cáº­p nháº­t.`,
        { audience: "admin" }
      );
      await load();
    } catch (error) {
      notificationService.error(
        "KhÃ´ng thá»ƒ cáº­p nháº­t yÃªu cáº§u rÃºt tiá»n",
        error.response?.data?.message || "Lá»—i khi xá»­ lÃ½ yÃªu cáº§u rÃºt tiá»n. Vui lÃ²ng thá»­ láº¡i.",
        {
          audience: "admin",
          priority: "high",
          key: `withdrawals-act-${request._id}-${action}`,
          actions: [{ label: "Thá»­ láº¡i", onClick: () => executeAct(request, action, payload) }],
        }
      );
    } finally {
      setSavingId("");
    }
  };

  // Thao tÃ¡c duyá»‡t/tá»« chá»‘i tá»« dÃ²ng tháº»
  const act = async (request, action, payload = {}) => {
    if (action === "rejected") {
      setRejectingItem({ request, action, payload });
      return;
    }
    await executeAct(request, action, payload);
  };

  // Thá»‘ng kÃª nhanh
  const stats = useMemo(() => {
    const pending = requests.filter((r) => r.status === "pending");
    const approved = requests.filter((r) => r.status === "approved");
    const paid = requests.filter((r) => r.status === "paid");
    const rejected = requests.filter((r) => r.status === "rejected");
    return {
      pendingCount: pending.length,
      pendingAmount: pending.reduce((sum, r) => sum + (r.amount || 0), 0),
      approvedCount: approved.length,
      approvedAmount: approved.reduce((sum, r) => sum + (r.amount || 0), 0),
      paidCount: paid.length,
      paidAmount: paid.reduce((sum, r) => sum + (r.amount || 0), 0),
      rejectedCount: rejected.length,
    };
  }, [requests]);

  // Danh sÃ¡ch Ä‘Ã£ lá»c theo tab & tÃ¬m kiáº¿m
  const filteredRequests = useMemo(() => {
    return requests.filter((req) => {
      if (activeTab !== "all" && req.status !== activeTab) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      const code = req._id ? req._id.toLowerCase() : "";
      const actor = req.actorType ? req.actorType.toLowerCase() : "";
      const ref = req.bankTransactionReference
        ? req.bankTransactionReference.toLowerCase()
        : "";
      const reason = req.rejectionReason ? req.rejectionReason.toLowerCase() : "";
      return (
        code.includes(q) ||
        actor.includes(q) ||
        ref.includes(q) ||
        reason.includes(q)
      );
    });
  }, [requests, activeTab, searchQuery]);

  return (
    <main className="withdrawal-page">
      {/* Header Card */}
      <header className="withdrawal-header-card">
        <div className="header-text-block">
          <div className="header-kicker">
            <HandCoins size={14} />
            <span>Thanh toÃ¡n thá»§ cÃ´ng Â· RÃºt tiá»n vÃ­</span>
          </div>
          <h1>YÃªu cáº§u rÃºt tiá»n</h1>
          <p>
            Duyá»‡t yÃªu cáº§u rÃºt tiá»n tá»« Äá»‘i tÃ¡c NhÃ  hÃ ng & Shipper. Má»Ÿ thÃ´ng tin tÃ i khoáº£n
            nháº­n dáº¡ng popup, chuyá»ƒn khoáº£n vÃ  xÃ¡c nháº­n mÃ£ giao dá»‹ch.
          </p>
        </div>

        <button
          type="button"
          className="btn-refresh-withdrawals"
          onClick={load}
          disabled={loading}
          title="LÃ m má»›i danh sÃ¡ch"
        >
          <RefreshCw size={15} className={loading ? "spin-icon" : ""} />
          <span>LÃ m má»›i</span>
        </button>
      </header>

      {/* KPI Stats */}
      <section className="withdrawal-stats-grid">
        <article className="stat-card pending">
          <div className="stat-icon-box pending">
            <Clock3 size={20} />
          </div>
          <div className="stat-body">
            <span className="stat-title">Chá» duyá»‡t</span>
            <div className="stat-value">{stats.pendingCount} yÃªu cáº§u</div>
            <span className="stat-sub">
              Tá»•ng tiá»n: <strong>{money(stats.pendingAmount)}</strong>
            </span>
          </div>
        </article>

        <article className="stat-card approved">
          <div className="stat-icon-box approved">
            <Landmark size={20} />
          </div>
          <div className="stat-body">
            <span className="stat-title">ÄÃ£ duyá»‡t (Chá» chuyá»ƒn)</span>
            <div className="stat-value">{stats.approvedCount} yÃªu cáº§u</div>
            <span className="stat-sub">
              Cáº§n chuyá»ƒn: <strong>{money(stats.approvedAmount)}</strong>
            </span>
          </div>
        </article>

        <article className="stat-card paid">
          <div className="stat-icon-box paid">
            <CheckCircle2 size={20} />
          </div>
          <div className="stat-body">
            <span className="stat-title">ÄÃ£ hoÃ n táº¥t chuyá»ƒn</span>
            <div className="stat-value">{stats.paidCount} yÃªu cáº§u</div>
            <span className="stat-sub">
              ÄÃ£ chi: <strong>{money(stats.paidAmount)}</strong>
            </span>
          </div>
        </article>
      </section>

      {/* Toolbar: Tabs & Search */}
      <section className="withdrawal-toolbar">
        <div className="withdrawal-tabs-list" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "all"}
            className={`tab-btn ${activeTab === "all" ? "active" : ""}`}
            onClick={() => setActiveTab("all")}
          >
            <span>Táº¥t cáº£</span>
            <span className="tab-badge">{requests.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "pending"}
            className={`tab-btn ${activeTab === "pending" ? "active" : ""}`}
            onClick={() => setActiveTab("pending")}
          >
            <span>Chá» duyá»‡t</span>
            {stats.pendingCount > 0 && (
              <span className="tab-badge warning">{stats.pendingCount}</span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "approved"}
            className={`tab-btn ${activeTab === "approved" ? "active" : ""}`}
            onClick={() => setActiveTab("approved")}
          >
            <span>Chá» chuyá»ƒn tiá»n</span>
            {stats.approvedCount > 0 && (
              <span className="tab-badge blue">{stats.approvedCount}</span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "paid"}
            className={`tab-btn ${activeTab === "paid" ? "active" : ""}`}
            onClick={() => setActiveTab("paid")}
          >
            <span>ÄÃ£ chuyá»ƒn tiá»n</span>
            <span className="tab-badge">{stats.paidCount}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "rejected"}
            className={`tab-btn ${activeTab === "rejected" ? "active" : ""}`}
            onClick={() => setActiveTab("rejected")}
          >
            <span>ÄÃ£ tá»« chá»‘i</span>
            <span className="tab-badge">{stats.rejectedCount}</span>
          </button>
        </div>

        <div className="withdrawal-search-wrap">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            className="search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="TÃ¬m theo mÃ£ Ä‘Æ¡n, Ä‘á»‘i tÃ¡c, mÃ£ GD..."
          />
          {searchQuery && (
            <button
              type="button"
              className="btn-clear-search"
              onClick={() => setSearchQuery("")}
            >
              <X size={14} />
            </button>
          )}
        </div>
      </section>

      {/* Main Content List */}
      {loading ? (
        <section className="withdrawal-state-box">
          <div className="apple-spinner" />
          <p>Äang táº£i danh sÃ¡ch yÃªu cáº§u rÃºt tiá»n...</p>
        </section>
      ) : filteredRequests.length === 0 ? (
        <section className="withdrawal-state-box empty">
          <div className="empty-icon-circle">
            <HandCoins size={36} />
          </div>
          <h3>KhÃ´ng tÃ¬m tháº¥y yÃªu cáº§u rÃºt tiá»n</h3>
          <p>
            {searchQuery
              ? `KhÃ´ng cÃ³ káº¿t quáº£ nÃ o khá»›p vá»›i "${searchQuery}".`
              : "Hiá»‡n khÃ´ng cÃ³ yÃªu cáº§u nÃ o trong danh má»¥c nÃ y."}
          </p>
          {searchQuery && (
            <button
              type="button"
              className="btn-reset-search"
              onClick={() => setSearchQuery("")}
            >
              XÃ³a tÃ¬m kiáº¿m
            </button>
          )}
        </section>
      ) : (
        <section className="withdrawal-card-list">
          {filteredRequests.map((request) => {
            const isShipper = request.actorType === "shipper";
            const reqCode = request._id.slice(-8).toUpperCase();
            const statusConfig =
              STATUS_CONFIG[request.status] || STATUS_CONFIG.pending;
            const StatusIcon = statusConfig.icon;
            const isSaving = savingId === request._id;
            const isOpening = detailsLoadingId === request._id;

            return (
              <article key={request._id} className="withdrawal-item-card">
                {/* Cá»™t 1: ThÃ´ng tin Ä‘á»‘i tÃ¡c & mÃ£ Ä‘Æ¡n */}
                <div className="card-cell cell-identity">
                  <div className="actor-badge-row">
                    <span className={`actor-type-tag ${isShipper ? "shipper" : "restaurant"}`}>
                      {isShipper ? <Bike size={13} /> : <Store size={13} />}
                      <span>{isShipper ? "Shipper" : "NhÃ  hÃ ng"}</span>
                    </span>
                    <span className="req-code-mono">#{reqCode}</span>
                  </div>

                  <div className="req-time-row">
                    <Clock3 size={13} />
                    <span>{date(request.createdAt)}</span>
                  </div>
                </div>

                {/* Cá»™t 2: Sá»‘ tiá»n & Tráº¡ng thÃ¡i */}
                <div className="card-cell cell-amount">
                  <div className="amount-display">{money(request.amount)}</div>
                  <div className={`status-pill ${statusConfig.className}`}>
                    <StatusIcon size={13} />
                    <span>{statusConfig.label}</span>
                  </div>
                </div>

                {/* Cá»™t 3: NÃºt thao tÃ¡c (Gá»n gÃ ng, cÃ¢n Ä‘á»‘i) */}
                <div className="card-cell cell-actions">
                  {request.status === "pending" && (
                    <div className="button-pair-row">
                      <button
                        type="button"
                        className="btn-action-approve"
                        disabled={isSaving}
                        onClick={() => act(request, "approve")}
                      >
                        <Check size={15} />
                        <span>{isSaving ? "Äang duyá»‡tâ€¦" : "Duyá»‡t yÃªu cáº§u"}</span>
                      </button>

                      <button
                        type="button"
                        className="btn-action-reject"
                        disabled={isSaving}
                        onClick={() => act(request, "reject")}
                      >
                        <X size={15} />
                        <span>Tá»« chá»‘i</span>
                      </button>
                    </div>
                  )}

                  {request.status === "approved" && (
                    <div className="button-pair-row">
                      <button
                        type="button"
                        className="btn-action-payout"
                        disabled={isOpening || isSaving}
                        onClick={() => openPayoutDialog(request)}
                      >
                        <Landmark size={15} />
                        <span>
                          {isOpening ? "Äang má»Ÿâ€¦" : "ThÃ´ng tin nháº­n tiá»n & Chuyá»ƒn"}
                        </span>
                      </button>

                      <button
                        type="button"
                        className="btn-action-reject"
                        disabled={isSaving || isOpening}
                        onClick={() => act(request, "reject")}
                        title="Tá»« chá»‘i yÃªu cáº§u nÃ y"
                      >
                        <X size={15} />
                        <span>Tá»« chá»‘i</span>
                      </button>
                    </div>
                  )}

                  {request.status === "paid" && (
                    <div className="paid-ref-cluster">
                      <div className="ref-tag-box" title="MÃ£ giao dá»‹ch ngÃ¢n hÃ ng">
                        Ref: <code>{request.bankTransactionReference || "â€”"}</code>
                      </div>
                      <button
                        type="button"
                        className="btn-action-view"
                        disabled={isOpening}
                        onClick={() => openPayoutDialog(request)}
                        title="Xem láº¡i tÃ i khoáº£n Ä‘Ã£ nháº­n tiá»n"
                      >
                        <Eye size={14} />
                        <span>{isOpening ? "Äang táº£iâ€¦" : "Xem tÃ i khoáº£n"}</span>
                      </button>
                    </div>
                  )}

                  {request.status === "rejected" && (
                    <div className="rejected-reason-box">
                      <XCircle size={14} />
                      <span>{request.rejectionReason || "ÄÃ£ giáº£i phÃ³ng tiá»n giá»¯ chá»—"}</span>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Dialog ThÃ´ng tin nháº­n tiá»n */}
      {activeDialogRequest && activePayoutDetails && (
        <PayoutModal
          request={activeDialogRequest}
          payoutDetails={activePayoutDetails}
          onClose={() => {
            setActiveDialogRequest(null);
            setActivePayoutDetails(null);
          }}
          onConfirmPaid={(req, ref) =>
            act(req, "paid", { bankTransactionReference: ref })
          }
          onReject={(req) => act(req, "reject")}
        />
      )}

      <ConfirmModal
        open={Boolean(rejectingItem)}
        title="Tá»« chá»‘i yÃªu cáº§u rÃºt tiá»n"
        message={
          rejectingItem
            ? `Tá»« chá»‘i yÃªu cáº§u rÃºt ${money(rejectingItem.request.amount)}? Sá»‘ tiá»n giá»¯ chá»— sáº½ Ä‘Æ°á»£c giáº£i phÃ³ng vá» vÃ­.`
            : ""
        }
        confirmText="Tá»« chá»‘i yÃªu cáº§u"
        cancelText="Quay láº¡i"
        danger
        isLoading={Boolean(savingId)}
        onClose={() => setRejectingItem(null)}
        onConfirm={async () => {
          const item = rejectingItem;
          setRejectingItem(null);
          await executeAct(item.request, item.action, item.payload);
        }}
      />
    </main>
  );
};

export default Withdrawals;
