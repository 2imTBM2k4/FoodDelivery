import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { notificationService } from "@food-delivery/web-ui/utils/toast";
import {
  Building2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Send,
  Loader2,
  ArrowRight,
  ShieldCheck,
  Store,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import "./BrandUpgrade.css";

const BrandUpgrade = ({ url = import.meta.env.VITE_API_URL || "http://localhost:4000", onUpgradeSuccess }) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [appData, setAppData] = useState(null);

  const [form, setForm] = useState({
    brandName: "",
    taxCode: "",
    representativeName: "",
    phone: "",
    licenseImages: "",
    notes: "",
  });

  const fetchApplication = useCallback(async () => {
    try {
      setLoading(true);
      const res = await axios.get(`${url}/api/merchant/brand-application`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      });
      if (res.data.success) {
        setAppData(res.data.data);
        const app = res.data.data?.brandApplication;
        if (app && app.status !== "not_registered") {
          setForm({
            brandName: app.brandName || "",
            taxCode: app.taxCode || "",
            representativeName: app.representativeName || "",
            phone: app.phone || "",
            licenseImages: Array.isArray(app.licenseImages) ? app.licenseImages.join(", ") : "",
            notes: app.notes || "",
          });
        }
      }
    } catch (err) {
      console.error("Fetch brand application error:", err);
    } finally {
      setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    fetchApplication();
  }, [fetchApplication]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.brandName.trim() || !form.representativeName.trim() || !form.phone.trim()) {
      notificationService.warning(
        "Thiáº¿u thÃ´ng tin",
        "Vui lÃ²ng Ä‘iá»n Ä‘áº§y Ä‘á»§ TÃªn thÆ°Æ¡ng hiá»‡u, NgÆ°á»i Ä‘áº¡i diá»‡n vÃ  Sá»‘ Ä‘iá»‡n thoáº¡i.",
        { audience: "restaurant" }
      );
      return;
    }

    try {
      setSubmitting(true);
      const imageList = form.licenseImages
        ? form.licenseImages.split(",").map((s) => s.trim()).filter(Boolean)
        : [];

      const payload = {
        brandName: form.brandName.trim(),
        taxCode: form.taxCode.trim(),
        representativeName: form.representativeName.trim(),
        phone: form.phone.trim(),
        licenseImages: imageList,
        notes: form.notes.trim(),
      };

      const res = await axios.post(`${url}/api/merchant/brand-application`, payload, {
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      });

      if (res.data.success) {
        notificationService.success(
          "Ná»™p há»“ sÆ¡ thÃ nh cÃ´ng!",
          "Há»“ sÆ¡ nÃ¢ng cáº¥p chuá»—i thÆ°Æ¡ng hiá»‡u Ä‘Ã£ Ä‘Æ°á»£c gá»­i tá»›i Quáº£n trá»‹ viÃªn Ä‘á»ƒ xÃ©t duyá»‡t.",
          { audience: "restaurant" }
        );
        await fetchApplication();
        if (onUpgradeSuccess) onUpgradeSuccess();
      } else {
        notificationService.error(
          "KhÃ´ng thá»ƒ gá»­i há»“ sÆ¡",
          res.data.message || "Vui lÃ²ng kiá»ƒm tra láº¡i thÃ´ng tin.",
          { audience: "restaurant" }
        );
      }
    } catch (err) {
      notificationService.error(
        "Lá»—i gá»­i há»“ sÆ¡",
        err.response?.data?.message || err.message || "KhÃ´ng thá»ƒ káº¿t ná»‘i Ä‘áº¿n mÃ¡y chá»§.",
        { audience: "restaurant", priority: "high" }
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: "grid", placeItems: "center", minHeight: "260px" }}>
        <Loader2 size={32} className="spin" color="#3b82f6" />
      </div>
    );
  }

  const isBrand = appData?.type === "brand" || appData?.brandApplication?.status === "approved";
  const appStatus = appData?.brandApplication?.status || "not_registered";

  return (
    <div className="brand-upgrade-container">
      {/* TRáº NG THÃI 1: ÄÃƒ LÃ€ CHUá»–I THÆ¯Æ NG HIá»†U */}
      {isBrand && (
        <div className="brand-success-card">
          <div className="brand-success-header">
            <div className="brand-success-icon">
              <ShieldCheck size={28} />
            </div>
            <div className="brand-success-text">
              <h3>Chuá»—i thÆ°Æ¡ng hiá»‡u Ä‘a chi nhÃ¡nh</h3>
              <p>TÃ i khoáº£n cá»§a báº¡n Ä‘Ã£ Ä‘Æ°á»£c nÃ¢ng cáº¥p lÃªn Chá»§ thÆ°Æ¡ng hiá»‡u (Brand Owner).</p>
            </div>
          </div>

          <div className="brand-details-grid" style={{ marginTop: 12 }}>
            <div className="brand-detail-item">
              <span className="brand-detail-label">TÃªn thÆ°Æ¡ng hiá»‡u chuá»—i</span>
              <span className="brand-detail-value">{appData?.name || appData?.brandApplication?.brandName}</span>
            </div>
            <div className="brand-detail-item">
              <span className="brand-detail-label">MÃ´ hÃ¬nh hoáº¡t Ä‘á»™ng</span>
              <span className="brand-detail-value" style={{ color: "#16a34a" }}>Äa chi nhÃ¡nh táº­p trung</span>
            </div>
          </div>

          <div className="brand-perks-list">
            <div className="brand-perk-item">
              <CheckCircle2 size={18} />
              <span>ToÃ n quyá»n quáº£n lÃ½ vÃ  cáº­p nháº­t Menu gá»‘c cá»§a thÆ°Æ¡ng hiá»‡u trÃªn toÃ n há»‡ thá»‘ng.</span>
            </div>
            <div className="brand-perk-item">
              <CheckCircle2 size={18} />
              <span>Má»Ÿ thÃªm nhiá»u chi nhÃ¡nh con vÃ  phÃ¢n quyá»n quáº£n lÃ½ cho tá»«ng chi nhÃ¡nh.</span>
            </div>
            <div className="brand-perk-item">
              <CheckCircle2 size={18} />
              <span>Quáº£n trá»‹ doanh thu vÃ  giÃ¡m sÃ¡t váº­n hÃ nh giao hÃ ng cá»§a toÃ n bá»™ chuá»—i.</span>
            </div>
          </div>

          <div style={{ marginTop: 8 }}>
            <button
              type="button"
              className="brand-btn-submit"
              onClick={() => navigate("/branches")}
              style={{ backgroundColor: "#15803d" }}
            >
              <span>Quáº£n lÃ½ danh sÃ¡ch chi nhÃ¡nh</span>
              <ArrowRight size={17} />
            </button>
          </div>
        </div>
      )}

      {/* TRáº NG THÃI 2: ÄANG CHá»œ ADMIN DUYá»†T (PENDING) */}
      {!isBrand && appStatus === "pending" && (
        <div className="brand-status-card">
          <div className="brand-status-header">
            <h3 className="brand-status-title">
              <Building2 size={22} color="#d97706" />
              <span>Há»“ sÆ¡ nÃ¢ng cáº¥p chuá»—i thÆ°Æ¡ng hiá»‡u</span>
            </h3>
            <span className="brand-upgrade-badge pending">
              <Clock size={14} />
              <span>Äang chá» Admin duyá»‡t</span>
            </span>
          </div>

          <p style={{ color: "#475569", fontSize: "0.92rem", marginBottom: 20 }}>
            Há»“ sÆ¡ Ä‘Äƒng kÃ½ nÃ¢ng cáº¥p quÃ¡n cÃ¡ nhÃ¢n lÃªn chuá»—i thÆ°Æ¡ng hiá»‡u Ä‘a chi nhÃ¡nh cá»§a báº¡n Ä‘ang Ä‘Æ°á»£c ban quáº£n trá»‹ xÃ©t duyá»‡t.
          </p>

          <div className="brand-details-grid">
            <div className="brand-detail-item">
              <span className="brand-detail-label">TÃªn chuá»—i Ä‘á» xuáº¥t</span>
              <span className="brand-detail-value">{appData?.brandApplication?.brandName || "â€”"}</span>
            </div>
            <div className="brand-detail-item">
              <span className="brand-detail-label">MÃ£ sá»‘ thuáº¿</span>
              <span className="brand-detail-value">{appData?.brandApplication?.taxCode || "â€”"}</span>
            </div>
            <div className="brand-detail-item">
              <span className="brand-detail-label">NgÆ°á»i Ä‘áº¡i diá»‡n phÃ¡p luáº­t</span>
              <span className="brand-detail-value">{appData?.brandApplication?.representativeName || "â€”"}</span>
            </div>
            <div className="brand-detail-item">
              <span className="brand-detail-label">Sá»‘ Ä‘iá»‡n thoáº¡i liÃªn há»‡</span>
              <span className="brand-detail-value">{appData?.brandApplication?.phone || "â€”"}</span>
            </div>
            <div className="brand-detail-item">
              <span className="brand-detail-label">NgÃ y ná»™p há»“ sÆ¡</span>
              <span className="brand-detail-value">
                {appData?.brandApplication?.submittedAt
                  ? new Date(appData.brandApplication.submittedAt).toLocaleDateString("vi-VN")
                  : "â€”"}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* TRáº NG THÃI 3: CHÆ¯A Ná»˜P HOáº¶C Bá»Š Tá»ª CHá»I (Cáº¦N Gá»¬I Láº I) */}
      {!isBrand && appStatus !== "pending" && (
        <form className="brand-upgrade-form" onSubmit={handleSubmit}>
          <div className="brand-status-header" style={{ marginBottom: 0, paddingBottom: 12 }}>
            <div>
              <h3 className="brand-status-title">
                <Store size={22} color="#2563eb" />
                <span>ÄÄƒng kÃ½ thÆ°Æ¡ng hiá»‡u chuá»—i nhÃ  hÃ ng</span>
              </h3>
              <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "0.88rem" }}>
                NÃ¢ng cáº¥p tá»« quÃ¡n cÃ¡ nhÃ¢n lÃªn chuá»—i Ä‘a chi nhÃ¡nh Ä‘á»ƒ má»Ÿ rá»™ng quy mÃ´ kinh doanh.
              </p>
            </div>
            {appStatus === "rejected" && (
              <span className="brand-upgrade-badge rejected">
                <AlertTriangle size={14} />
                <span>Bá»‹ tá»« chá»‘i</span>
              </span>
            )}
          </div>

          {appStatus === "rejected" && (
            <div className="brand-reject-alert">
              <AlertTriangle size={20} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <h4>LÃ½ do tá»« chá»‘i tá»« Quáº£n trá»‹ viÃªn:</h4>
                <p>{appData?.brandApplication?.rejectReason || "Há»“ sÆ¡ chÆ°a Ä‘áº¡t tiÃªu chuáº©n theo quy Ä‘á»‹nh."}</p>
                <p style={{ marginTop: 4, fontWeight: 500, color: "#7f1d1d" }}>
                  Vui lÃ²ng kiá»ƒm tra, bá»• sung thÃ´ng tin chÃ­nh xÃ¡c vÃ  gá»­i láº¡i há»“ sÆ¡.
                </p>
              </div>
            </div>
          )}

          <div className="brand-form-row">
            <div className="brand-form-field">
              <label htmlFor="bu-brand-name">
                TÃªn chuá»—i thÆ°Æ¡ng hiá»‡u <span className="required">*</span>
              </label>
              <input
                id="bu-brand-name"
                type="text"
                placeholder="VÃ­ dá»¥: Chuá»—i Phá»Ÿ BÃ² Gia Truyá»n Nam Äá»‹nh"
                value={form.brandName}
                onChange={(e) => setForm({ ...form, brandName: e.target.value })}
                required
                disabled={submitting}
              />
              <span className="helper-text">TÃªn hiá»ƒn thá»‹ thÆ°Æ¡ng hiá»‡u chÃ­nh thá»©c trÃªn á»©ng dá»¥ng khÃ¡ch hÃ ng</span>
            </div>

            <div className="brand-form-field">
              <label htmlFor="bu-tax-code">MÃ£ sá»‘ thuáº¿ doanh nghiá»‡p / há»™ kinh doanh</label>
              <input
                id="bu-tax-code"
                type="text"
                placeholder="VÃ­ dá»¥: 0312345678"
                value={form.taxCode}
                onChange={(e) => setForm({ ...form, taxCode: e.target.value })}
                disabled={submitting}
              />
              <span className="helper-text">KhÃ´ng báº¯t buá»™c náº¿u lÃ  há»™ kinh doanh nhá»</span>
            </div>
          </div>

          <div className="brand-form-row">
            <div className="brand-form-field">
              <label htmlFor="bu-rep-name">
                Há» vÃ  tÃªn ngÆ°á»i Ä‘áº¡i diá»‡n <span className="required">*</span>
              </label>
              <input
                id="bu-rep-name"
                type="text"
                placeholder="VÃ­ dá»¥: Nguyá»…n VÄƒn An"
                value={form.representativeName}
                onChange={(e) => setForm({ ...form, representativeName: e.target.value })}
                required
                disabled={submitting}
              />
            </div>

            <div className="brand-form-field">
              <label htmlFor="bu-phone">
                Sá»‘ Ä‘iá»‡n thoáº¡i liÃªn há»‡ <span className="required">*</span>
              </label>
              <input
                id="bu-phone"
                type="tel"
                placeholder="VÃ­ dá»¥: 0912345678"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                required
                disabled={submitting}
              />
            </div>
          </div>

          <div className="brand-form-field">
            <label htmlFor="bu-license">Link áº£nh Giáº¥y phÃ©p kinh doanh / Vá»‡ sinh ATTP</label>
            <input
              id="bu-license"
              type="text"
              placeholder="Nháº­p Ä‘Æ°á»ng dáº«n áº£nh giáº¥y phÃ©p (phÃ¢n cÃ¡ch bá»Ÿi dáº¥u pháº©y náº¿u nhiá»u áº£nh)"
              value={form.licenseImages}
              onChange={(e) => setForm({ ...form, licenseImages: e.target.value })}
              disabled={submitting}
            />
            <span className="helper-text">Há»— trá»£ cÃ¡c link áº£nh chá»©ng thá»±c phÃ¡p lÃ½ cá»­a hÃ ng</span>
          </div>

          <div className="brand-form-field">
            <label htmlFor="bu-notes">Ghi chÃº & Káº¿ hoáº¡ch má»Ÿ rá»™ng chuá»—i</label>
            <textarea
              id="bu-notes"
              rows={3}
              placeholder="Dá»± kiáº¿n má»Ÿ thÃªm chi nhÃ¡nh táº¡i cÃ¡c khu vá»±c nÃ o, sá»‘ lÆ°á»£ng chi nhÃ¡nh..."
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              disabled={submitting}
            />
          </div>

          <div className="brand-form-actions">
            <button type="submit" className="brand-btn-submit" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 size={16} className="spin" />
                  <span>Äang gá»­i há»“ sÆ¡...</span>
                </>
              ) : (
                <>
                  <Send size={16} />
                  <span>{appStatus === "rejected" ? "Sá»­a vÃ  ná»™p láº¡i há»“ sÆ¡" : "Ná»™p há»“ sÆ¡ xÃ©t duyá»‡t"}</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export default BrandUpgrade;
