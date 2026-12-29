import { useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { HandCoins, Landmark, RefreshCw, WalletCards } from "lucide-react";
import { notificationService } from "@food-delivery/web-ui/utils/toast";
import { AuthContext } from "../../context/AuthContext";
import { formatVND } from "@food-delivery/web-ui/utils/money";
import "./Withdrawals.css";

const statusLabel = { pending: "Chá» duyá»‡t", approved: "ÄÃ£ duyá»‡t", paid: "ÄÃ£ tráº£", rejected: "Tá»« chá»‘i" };
const Withdrawals = ({ url }) => {
  const { user } = useContext(AuthContext);
  const [requests, setRequests] = useState([]); const [transactions, setTransactions] = useState([]); const [amount, setAmount] = useState(""); const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false);
  const [bank, setBank] = useState({ bankName: "", accountHolder: "", accountNumber: "" }); const [bankMasked, setBankMasked] = useState(""); const [bankSaving, setBankSaving] = useState(false);
  const [walletBalance, setWalletBalance] = useState(null);
  const headers = () => ({ Authorization: `Bearer ${localStorage.getItem("token")}` });
  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [withdrawals, account, ledger, balanceRes] = await Promise.all([
        axios.get(`${url}/api/restaurant-withdrawals`, { headers: headers() }),
        axios.get(`${url}/api/restaurant/me/bank-account`, { headers: headers() }),
        axios.get(`${url}/api/restaurant-withdrawals/transactions`, { headers: headers() }),
        axios.get(`${url}/api/restaurant-withdrawals/balance`, { headers: headers() }).catch(() => null),
      ]);
      setRequests(withdrawals.data.data || []);
      setTransactions(ledger.data.data || []);
      if (balanceRes?.data?.data?.balance !== undefined) {
        setWalletBalance(balanceRes.data.data.balance);
      }
      setBank((current) => ({
        ...current,
        bankName: account.data.data?.bankName || "",
        accountHolder: account.data.data?.accountHolder || "",
      }));
      setBankMasked(account.data.data?.accountNumberMasked || "");
    } catch (error) {
      notificationService.error(
        "KhÃ´ng thá»ƒ táº£i vÃ­ nhÃ  hÃ ng",
        error.response?.data?.message || "Vui lÃ²ng kiá»ƒm tra káº¿t ná»‘i máº¡ng vÃ  thá»­ láº¡i.",
        {
          audience: "restaurant",
          priority: "high",
          key: "restaurant-wallet-load",
          actions: [{ label: "Thá»­ láº¡i", onClick: load }],
        }
      );
    } finally {
      setLoading(false);
    }
  }, [url]);

  useEffect(() => { load(); }, [load]);

  const submitWithdrawal = async (event) => {
    event.preventDefault();
    const value = Number(amount);
    if (!Number.isInteger(value) || value <= 0) {
      notificationService.warning(
        "Sá»‘ tiá»n rÃºt khÃ´ng há»£p lá»‡",
        "Vui lÃ²ng nháº­p sá»‘ tiá»n rÃºt há»£p lá»‡ lÃ  sá»‘ nguyÃªn dÆ°Æ¡ng.",
        { audience: "restaurant", key: "restaurant-withdrawal-amount-invalid" }
      );
      return;
    }
    setSaving(true);
    try {
      await axios.post(`${url}/api/restaurant-withdrawals`, { amount: value }, { headers: headers() });
      setAmount("");
      notificationService.success("ÄÃ£ gá»­i yÃªu cáº§u rÃºt tiá»n", "Sá»‘ dÆ° chá»‰ bá»‹ trá»« sau khi chuyá»ƒn khoáº£n Ä‘Æ°á»£c xÃ¡c nháº­n.", { audience: "restaurant" });
      await load();
    } catch (error) {
      notificationService.error(
        "KhÃ´ng thá»ƒ táº¡o yÃªu cáº§u rÃºt tiá»n",
        error.response?.data?.message || "Vui lÃ²ng kiá»ƒm tra láº¡i sá»‘ dÆ° kháº£ dá»¥ng vÃ  thá»­ láº¡i.",
        { audience: "restaurant", priority: "high", key: "restaurant-withdrawal-create-error" }
      );
    } finally {
      setSaving(false);
    }
  };

  const submitBank = async (event) => {
    event.preventDefault();
    if (!bank.bankName.trim() || !bank.accountHolder.trim() || !bank.accountNumber.trim()) {
      notificationService.warning(
        "Thiáº¿u thÃ´ng tin ngÃ¢n hÃ ng",
        "Vui lÃ²ng nháº­p Ä‘áº§y Ä‘á»§ tÃªn ngÃ¢n hÃ ng, chá»§ tÃ i khoáº£n vÃ  sá»‘ tÃ i khoáº£n.",
        { audience: "restaurant", key: "restaurant-bank-incomplete" }
      );
      return;
    }
    setBankSaving(true);
    try {
      const response = await axios.put(`${url}/api/restaurant/me/bank-account`, bank, { headers: headers() });
      setBankMasked(response.data.data?.accountNumberMasked || "");
      setBank((current) => ({ ...current, accountNumber: "" }));
      notificationService.success("ÄÃ£ lÆ°u tÃ i khoáº£n ngÃ¢n hÃ ng", undefined, { audience: "restaurant" });
    } catch (error) {
      notificationService.error(
        "KhÃ´ng thá»ƒ lÆ°u tÃ i khoáº£n ngÃ¢n hÃ ng",
        error.response?.data?.message || "Vui lÃ²ng thá»­ láº¡i sau.",
        { audience: "restaurant", priority: "high", key: "restaurant-bank-save-error" }
      );
    } finally {
      setBankSaving(false);
    }
  };
  const reserved = requests.filter((request) => ["pending", "approved"].includes(request.status)).reduce((sum, request) => sum + (request.reservedAmount || request.amount || 0), 0); const balance = walletBalance !== null ? walletBalance : (user?.walletBalance || 0);
  return <main className="restaurant-withdrawals"><header><div><p className="restaurant-withdrawals__kicker"><WalletCards size={15} /> VÃ­ nhÃ  hÃ ng</p><h1>Wallet</h1><p>Quáº£n lÃ½ sá»‘ dÆ°, tÃ i khoáº£n nháº­n tiá»n vÃ  yÃªu cáº§u rÃºt tiá»n.</p></div><button type="button" onClick={load} disabled={loading}><RefreshCw size={16} /> LÃ m má»›i</button></header><section className="restaurant-wallet-stats" aria-label="Wallet balance"><article><span>Sá»‘ dÆ°</span><strong>{formatVND(balance)}</strong></article><article><span>Äang giá»¯ chá»—</span><strong>{formatVND(reserved)}</strong></article><article><span>CÃ³ thá»ƒ rÃºt</span><strong>{formatVND(Math.max(0, balance - reserved))}</strong></article></section><div className="restaurant-wallet-grid"><section className="restaurant-withdrawals__form"><h2><HandCoins size={18} /> RÃºt tiá»n</h2><p>YÃªu cáº§u Ä‘Æ°á»£c giá»¯ chá»— trÆ°á»›c, chá»‰ trá»« sá»‘ dÆ° khi admin xÃ¡c nháº­n Ä‘Ã£ chuyá»ƒn khoáº£n.</p><form onSubmit={submitWithdrawal}><label>Sá»‘ tiá»n rÃºt<input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="numeric" placeholder="Tá»‘i thiá»ƒu 500.000Ä‘" /></label><button type="submit" disabled={saving}>{saving ? "Äang gá»­i..." : "Gá»­i yÃªu cáº§u"}</button></form></section><section className="restaurant-withdrawals__form"><h2><Landmark size={18} /> TÃ i khoáº£n nháº­n tiá»n</h2>{bankMasked && <p>TÃ i khoáº£n hiá»‡n táº¡i: {bankMasked}</p>}<form onSubmit={submitBank}><label>NgÃ¢n hÃ ng<input required value={bank.bankName} onChange={(event) => setBank((current) => ({ ...current, bankName: event.target.value }))} /></label><label>Chá»§ tÃ i khoáº£n<input required value={bank.accountHolder} onChange={(event) => setBank((current) => ({ ...current, accountHolder: event.target.value }))} /></label><label>Sá»‘ tÃ i khoáº£n {bankMasked ? "má»›i" : ""}<input required value={bank.accountNumber} onChange={(event) => setBank((current) => ({ ...current, accountNumber: event.target.value }))} inputMode="numeric" /></label><button type="submit" disabled={bankSaving}>{bankSaving ? "Äang lÆ°u..." : "LÆ°u tÃ i khoáº£n"}</button></form></section></div><section className="restaurant-withdrawals__history"><h2>Lá»‹ch sá»­ giao dá»‹ch</h2>{loading ? <p>Äang táº£i...</p> : transactions.length === 0 ? <p>ChÆ°a cÃ³ giao dá»‹ch Ä‘Ã£ háº¡ch toÃ¡n.</p> : <div>{transactions.map((transaction) => <article key={transaction._id}><div><strong>{transaction.amount >= 0 ? "+" : ""}{formatVND(transaction.amount)}</strong><span>{new Date(transaction.createdAt).toLocaleString("vi-VN")}</span></div><span>{transaction.transactionType.replaceAll("_", " ")}</span></article>)}</div>}</section><section className="restaurant-withdrawals__history"><h2>Lá»‹ch sá»­ yÃªu cáº§u rÃºt tiá»n</h2>{loading ? <p>Äang táº£i...</p> : requests.length === 0 ? <p>ChÆ°a cÃ³ yÃªu cáº§u rÃºt tiá»n.</p> : <div>{requests.map((request) => <article key={request._id}><div><strong>{formatVND(request.amount)}</strong><span>{new Date(request.createdAt).toLocaleString("vi-VN")}</span></div><span className={`restaurant-withdrawal-status restaurant-withdrawal-status--${request.status}`}>{statusLabel[request.status] || request.status}</span>{request.status === "paid" && <small>MÃ£ GD: {request.bankTransactionReference}</small>}{request.status === "rejected" && <small>{request.rejectionReason || "Sá»‘ tiá»n giá»¯ chá»— Ä‘Ã£ Ä‘Æ°á»£c giáº£i phÃ³ng."}</small>}</article>)}</div>}</section></main>;
};
export default Withdrawals;
