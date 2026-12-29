import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { ArrowRight, HandCoins, RefreshCw, RotateCcw } from "lucide-react";
import { notificationService } from "@food-delivery/web-ui/utils/toast";
import "./Finance.css";

const money = (value) => `${new Intl.NumberFormat("vi-VN").format(value || 0)}Ä‘`;
const date = (value) => value ? new Date(value).toLocaleString("vi-VN") : "-";
const maskedAccount = (last4 = "") => last4 ? `â€¢â€¢â€¢â€¢ ${last4}` : "ChÆ°a cÃ³ sá»‘ tÃ i khoáº£n";

const Finance = ({ url }) => {
  const [refunds, setRefunds] = useState([]); const [withdrawals, setWithdrawals] = useState([]); const [loading, setLoading] = useState(true); const [tab, setTab] = useState("pending");
  const navigate = useNavigate(); const headers = () => ({ Authorization: `Bearer ${localStorage.getItem("token")}` });
  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [refundRes, withdrawalRes] = await Promise.all([
        axios.get(`${url}/api/refunds`, { headers: headers() }),
        axios.get(`${url}/api/withdrawals/admin`, { headers: headers() }),
      ]);
      setRefunds(refundRes.data.data || []);
      setWithdrawals(withdrawalRes.data.data || []);
    } catch (error) {
      notificationService.error(
        "KhÃ´ng thá»ƒ táº£i quáº£n lÃ½ tÃ i chÃ­nh",
        error.response?.data?.message || "Vui lÃ²ng kiá»ƒm tra káº¿t ná»‘i máº¡ng vÃ  thá»­ láº¡i.",
        {
          audience: "admin",
          priority: "high",
          key: "finance-load",
          actions: [{ label: "Thá»­ láº¡i", onClick: load }],
        }
      );
    } finally {
      setLoading(false);
    }
  }, [url]);
  useEffect(() => { load(); }, [load]);
  const entries = useMemo(() => [
    ...refunds.map((refund) => ({ id: `refund-${refund._id}`, type: "refund", status: refund.status, amount: refund.amount, createdAt: refund.createdAt, subject: refund.customer?.name || "KhÃ¡ch hÃ ng", detail: `ÄÆ¡n #${refund.order?.orderCode || refund.order?._id?.slice(-8).toUpperCase() || "-"}`, bank: `${refund.bank?.bankName || "-"} Â· ${maskedAccount(refund.bank?.accountNumberLast4)}` })),
    ...withdrawals.map((withdrawal) => ({ id: `withdrawal-${withdrawal._id}`, type: "withdrawal", status: withdrawal.status, amount: withdrawal.amount, createdAt: withdrawal.createdAt, subject: withdrawal.actorType === "shipper" ? "Shipper" : "NhÃ  hÃ ng", detail: `YÃªu cáº§u #${withdrawal._id.slice(-8).toUpperCase()}`, bank: withdrawal.bankTransactionReference ? `MÃ£ GD: ${withdrawal.bankTransactionReference}` : "ChÆ°a cÃ³ mÃ£ giao dá»‹ch" })),
  ].filter((entry) => tab === "pending" ? (entry.type === "refund" ? entry.status === "requested" : ["pending", "approved"].includes(entry.status)) : ["paid", "rejected"].includes(entry.status)).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)), [refunds, tab, withdrawals]);
  return <main className="finance-page"><header><div><p className="finance-kicker"><HandCoins size={15} /> Financial operations</p><h1>Quáº£n lÃ½ tÃ i chÃ­nh</h1><p>YÃªu cáº§u cáº§n xá»­ lÃ½ Ä‘Æ°á»£c Æ°u tiÃªn trÆ°á»›c, sau Ä‘Ã³ lÃ  lá»‹ch sá»­ quyáº¿t Ä‘á»‹nh.</p></div><button type="button" onClick={load} disabled={loading}><RefreshCw size={16} /> LÃ m má»›i</button></header><div className="finance-tabs" role="tablist" aria-label="Financial request state"><button type="button" role="tab" aria-selected={tab === "pending"} className={tab === "pending" ? "active" : ""} onClick={() => setTab("pending")}>Cáº§n xá»­ lÃ½</button><button type="button" role="tab" aria-selected={tab === "history"} className={tab === "history" ? "active" : ""} onClick={() => setTab("history")}>Lá»‹ch sá»­</button></div>{loading ? <p className="finance-state">Äang táº£iâ€¦</p> : entries.length === 0 ? <section className="finance-empty"><HandCoins size={30} /><h2>KhÃ´ng cÃ³ yÃªu cáº§u</h2><p>{tab === "pending" ? "KhÃ´ng cÃ³ refund hoáº·c withdrawal cáº§n xá»­ lÃ½." : "ChÆ°a cÃ³ lá»‹ch sá»­ tÃ i chÃ­nh."}</p></section> : <section className="finance-list">{entries.map((entry) => <article key={entry.id} className="finance-card"><div className={`finance-type finance-type--${entry.type}`}>{entry.type === "refund" ? <RotateCcw size={16} /> : <HandCoins size={16} />}<span>{entry.type === "refund" ? "HoÃ n tiá»n" : "RÃºt tiá»n"}</span></div><div><strong>{entry.subject}</strong><span>{entry.detail} Â· {date(entry.createdAt)}</span></div><div><strong>{money(entry.amount)}</strong><span>{entry.bank}</span></div><span className={`finance-status finance-status--${entry.status}`}>{entry.status === "requested" ? "Chá» duyá»‡t" : entry.status === "pending" ? "Chá» duyá»‡t" : entry.status === "approved" ? "ÄÃ£ duyá»‡t" : entry.status === "paid" ? "ÄÃ£ tráº£" : "Tá»« chá»‘i"}</span><button type="button" onClick={() => navigate(entry.type === "refund" ? "/refunds" : "/withdrawals")}>Xá»­ lÃ½ <ArrowRight size={15} /></button></article>)}</section>}</main>;
};
export default Finance;
