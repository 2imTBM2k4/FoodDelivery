import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { notificationService } from "@food-delivery/web-ui/utils/toast";
import {
  User,
  MapPin,
  Shield,
  Loader2,
  LogIn,
  Pencil,
  ChevronRight,
  ChevronDown,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  X,
  ShieldCheck,
  Mail,
  Eye,
  EyeOff,
  RotateCcw,
} from "lucide-react";
import { StoreContext } from "../../context/StoreContext";
import { EmptyState } from "@food-delivery/web-ui/components/StateBlock";
import "./Profile.css";
import AddressBookManager from "../../components/AddressBookManager/AddressBookManager";

const TABS = [
  { id: "info", label: "ThÃ´ng tin cÃ¡ nhÃ¢n", icon: User },
  { id: "address", label: "Äá»‹a chá»‰ giao hÃ ng", icon: MapPin },
  { id: "security", label: "Báº£o máº­t", icon: Shield },
];

const parseName = (fullName = "") => {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  const lastName = parts[parts.length - 1];
  const firstName = parts.slice(0, -1).join(" ");
  return { firstName, lastName };
};

const Profile = () => {
  const { token, customerApi, user, setUser, setShowLogin } = useContext(StoreContext);
  const [activeTab, setActiveTab] = useState("info");
  const [subView, setSubView] = useState("overview"); // "overview" | "name" | "phone" | "email"
  const fileInputRef = useRef(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Sub-field states
  const [nameState, setNameState] = useState({ firstName: "", lastName: "" });
  const [isFirstNameFocused, setIsFirstNameFocused] = useState(false);
  const [isLastNameFocused, setIsLastNameFocused] = useState(false);

  const [savingField, setSavingField] = useState(false);

  // Email change state (PhÆ°Æ¡ng Ã¡n B: 2 bÆ°á»›c báº£o máº­t)
  const [emailStep, setEmailStep] = useState("input"); // "input" | "otp"
  const [emailForm, setEmailForm] = useState({ newEmail: "", currentPassword: "" });
  const [showEmailPassword, setShowEmailPassword] = useState(false);
  const [emailOtp, setEmailOtp] = useState("");
  const [otpCountdown, setOtpCountdown] = useState(0);

  // Phone change state (XÃ¡c thá»±c 2 bÆ°á»›c qua Email OTP)
  const [phoneStep, setPhoneStep] = useState("input"); // "input" | "otp"
  const [phoneForm, setPhoneForm] = useState({ newPhone: "", currentPassword: "" });
  const [showPhonePassword, setShowPhonePassword] = useState(false);
  const [phoneOtp, setPhoneOtp] = useState("");
  const [phoneOtpCountdown, setPhoneOtpCountdown] = useState(0);

  // Security password state
  const [password, setPassword] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [savingPassword, setSavingPassword] = useState(false);

  // Sync state whenever user object changes
  useEffect(() => {
    if (!user) return;
    const { firstName, lastName } = parseName(user.name || "");
    setNameState({ firstName, lastName });
  }, [user]);

  // Countdown timer for email OTP
  useEffect(() => {
    let timer;
    if (otpCountdown > 0) {
      timer = setInterval(() => {
        setOtpCountdown((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [otpCountdown]);

  // Countdown timer for phone OTP
  useEffect(() => {
    let timer;
    if (phoneOtpCountdown > 0) {
      timer = setInterval(() => {
        setPhoneOtpCountdown((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [phoneOtpCountdown]);

  const handleAddressBookChange = useCallback((addressBook) => {
    setUser((current) => current ? { ...current, addressBook } : current);
  }, [setUser]);

  const handleAvatarPick = () => fileInputRef.current?.click();

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      notificationService.warning(
        "Tá»‡p khÃ´ng há»£p lá»‡",
        "Vui lÃ²ng chá»n tá»‡p hÃ¬nh áº£nh há»£p lá»‡ (JPG, PNG...).",
        { audience: "user", key: "avatar-file-type" }
      );
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      notificationService.warning(
        "KÃ­ch thÆ°á»›c tá»‡p quÃ¡ lá»›n",
        "Dung lÆ°á»£ng hÃ¬nh áº£nh Ä‘áº¡i diá»‡n pháº£i nhá» hÆ¡n 5MB.",
        { audience: "user", key: "avatar-file-size" }
      );
      return;
    }
    const formData = new FormData();
    formData.append("avatar", file);
    try {
      setUploadingAvatar(true);
      const res = await customerApi.put("/api/user/avatar", formData);
      if (res.data.success) {
        setUser(res.data.data);
        notificationService.success("Cáº­p nháº­t áº£nh Ä‘áº¡i diá»‡n thÃ nh cÃ´ng", undefined, { audience: "user" });
      } else {
        notificationService.error(
          "KhÃ´ng thá»ƒ táº£i lÃªn áº£nh Ä‘áº¡i diá»‡n",
          res.data.message || "Lá»—i khi cáº­p nháº­t áº£nh Ä‘áº¡i diá»‡n. Vui lÃ²ng thá»­ láº¡i.",
          { audience: "user", priority: "high", key: "profile-avatar-upload" }
        );
      }
    } catch (err) {
      notificationService.error(
        "KhÃ´ng thá»ƒ táº£i lÃªn áº£nh Ä‘áº¡i diá»‡n",
        err.response?.data?.message || "Lá»—i khi cáº­p nháº­t áº£nh Ä‘áº¡i diá»‡n. Vui lÃ²ng thá»­ láº¡i.",
        { audience: "user", priority: "high", key: "profile-avatar-upload" }
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveName = async (e) => {
    e?.preventDefault?.();
    const combinedName = [nameState.firstName.trim(), nameState.lastName.trim()]
      .filter(Boolean)
      .join(" ");

    if (!combinedName || combinedName.length < 2) {
      notificationService.warning("TÃªn khÃ´ng há»£p lá»‡", "Vui lÃ²ng nháº­p tÃªn cÃ³ Ã­t nháº¥t 2 kÃ½ tá»±.", { audience: "user" });
      return;
    }

    try {
      setSavingField(true);
      const res = await customerApi.put("/api/user/profile", {
        name: combinedName,
      });
      if (res.data.success) {
        setUser(res.data.data);
        notificationService.success("Cáº­p nháº­t tÃªn thÃ nh cÃ´ng", undefined, { audience: "user" });
        setSubView("overview");
      } else {
        notificationService.error(
          "KhÃ´ng thá»ƒ cáº­p nháº­t tÃªn",
          res.data.message || "Lá»—i khi lÆ°u thÃ´ng tin ngÆ°á»i dÃ¹ng. Vui lÃ²ng thá»­ láº¡i.",
          { audience: "user", priority: "high" }
        );
      }
    } catch (err) {
      notificationService.error(
        "KhÃ´ng thá»ƒ cáº­p nháº­t tÃªn",
        err.response?.data?.message || "Lá»—i khi lÆ°u thÃ´ng tin ngÆ°á»i dÃ¹ng. Vui lÃ²ng thá»­ láº¡i.",
        { audience: "user", priority: "high" }
      );
    } finally {
      setSavingField(false);
    }
  };

  const handleRequestPhoneChange = async (e) => {
    e?.preventDefault?.();
    const trimmedPhone = phoneForm.newPhone.trim();
    if (!trimmedPhone || !/^[0-9+\-\s()]{8,15}$/.test(trimmedPhone)) {
      notificationService.warning(
        "Sá»‘ Ä‘iá»‡n thoáº¡i khÃ´ng há»£p lá»‡",
        "Vui lÃ²ng nháº­p sá»‘ Ä‘iá»‡n thoáº¡i há»£p lá»‡ (8 - 15 chá»¯ sá»‘).",
        { audience: "user" }
      );
      return;
    }

    if (user?.phone && trimmedPhone === user.phone.trim()) {
      notificationService.warning(
        "Sá»‘ Ä‘iá»‡n thoáº¡i khÃ´ng Ä‘á»•i",
        "Sá»‘ Ä‘iá»‡n thoáº¡i má»›i pháº£i khÃ¡c sá»‘ Ä‘iá»‡n thoáº¡i hiá»‡n táº¡i.",
        { audience: "user" }
      );
      return;
    }

    if (!phoneForm.currentPassword) {
      notificationService.warning(
        "Thiáº¿u máº­t kháº©u",
        "Vui lÃ²ng nháº­p máº­t kháº©u hiá»‡n táº¡i Ä‘á»ƒ xÃ¡c thá»±c báº£o máº­t.",
        { audience: "user" }
      );
      return;
    }

    try {
      setSavingField(true);
      const res = await customerApi.post("/api/user/request-phone-change", {
        newPhone: trimmedPhone,
        currentPassword: phoneForm.currentPassword,
      });
      if (res.data.success) {
        notificationService.success(
          "ÄÃ£ gá»­i mÃ£ xÃ¡c nháº­n",
          res.data.message || `MÃ£ OTP Ä‘Ã£ Ä‘Æ°á»£c gá»­i Ä‘áº¿n email ${user?.email}. Vui lÃ²ng kiá»ƒm tra há»™p thÆ°.`,
          { audience: "user" }
        );
        setPhoneStep("otp");
        setPhoneOtp("");
        setPhoneOtpCountdown(60);
      } else {
        notificationService.error(
          "KhÃ´ng thá»ƒ gá»­i mÃ£ xÃ¡c nháº­n",
          res.data.message || "Lá»—i khi yÃªu cáº§u Ä‘á»•i sá»‘ Ä‘iá»‡n thoáº¡i. Vui lÃ²ng thá»­ láº¡i.",
          { audience: "user", priority: "high" }
        );
      }
    } catch (err) {
      notificationService.error(
        "KhÃ´ng thá»ƒ gá»­i mÃ£ xÃ¡c nháº­n",
        err.response?.data?.message || "Lá»—i khi yÃªu cáº§u Ä‘á»•i sá»‘ Ä‘iá»‡n thoáº¡i. Vui lÃ²ng thá»­ láº¡i.",
        { audience: "user", priority: "high" }
      );
    } finally {
      setSavingField(false);
    }
  };

  const handleConfirmPhoneChange = async (e) => {
    e?.preventDefault?.();
    const trimmedOtp = phoneOtp.trim();
    if (!trimmedOtp || !/^\d{6}$/.test(trimmedOtp)) {
      notificationService.warning("MÃ£ OTP khÃ´ng há»£p lá»‡", "Vui lÃ²ng nháº­p Ä‘áº§y Ä‘á»§ 6 chá»¯ sá»‘ mÃ£ xÃ¡c nháº­n.", { audience: "user" });
      return;
    }

    try {
      setSavingField(true);
      const res = await customerApi.post("/api/user/confirm-phone-change", {
        otp: trimmedOtp,
      });
      if (res.data.success) {
        setUser(res.data.data);
        notificationService.success("ThÃ nh cÃ´ng", "Cáº­p nháº­t sá»‘ Ä‘iá»‡n thoáº¡i thÃ nh cÃ´ng!", { audience: "user" });
        setSubView("overview");
        setPhoneStep("input");
        setPhoneForm({ newPhone: "", currentPassword: "" });
        setPhoneOtp("");
        setPhoneOtpCountdown(0);
      } else {
        notificationService.error(
          "XÃ¡c nháº­n tháº¥t báº¡i",
          res.data.message || "MÃ£ OTP khÃ´ng há»£p lá»‡ hoáº·c Ä‘Ã£ háº¿t háº¡n.",
          { audience: "user", priority: "high" }
        );
      }
    } catch (err) {
      notificationService.error(
        "XÃ¡c nháº­n tháº¥t báº¡i",
        err.response?.data?.message || "MÃ£ OTP khÃ´ng há»£p lá»‡ hoáº·c Ä‘Ã£ háº¿t háº¡n.",
        { audience: "user", priority: "high" }
      );
    } finally {
      setSavingField(false);
    }
  };

  const handleResendPhoneOtp = async () => {
    if (phoneOtpCountdown > 0 || savingField) return;
    const trimmedPhone = phoneForm.newPhone.trim();
    try {
      setSavingField(true);
      const res = await customerApi.post("/api/user/request-phone-change", {
        newPhone: trimmedPhone,
        currentPassword: phoneForm.currentPassword,
      });
      if (res.data.success) {
        notificationService.success(
          "ÄÃ£ gá»­i láº¡i mÃ£",
          `MÃ£ OTP má»›i Ä‘Ã£ Ä‘Æ°á»£c gá»­i Ä‘áº¿n email ${user?.email}.`,
          { audience: "user" }
        );
        setPhoneOtpCountdown(60);
      } else {
        notificationService.error(
          "KhÃ´ng thá»ƒ gá»­i láº¡i mÃ£",
          res.data.message || "Lá»—i khi gá»­i láº¡i mÃ£ OTP.",
          { audience: "user", priority: "high" }
        );
      }
    } catch (err) {
      notificationService.error(
        "KhÃ´ng thá»ƒ gá»­i láº¡i mÃ£",
        err.response?.data?.message || "Lá»—i khi gá»­i láº¡i mÃ£ OTP.",
        { audience: "user", priority: "high" }
      );
    } finally {
      setSavingField(false);
    }
  };

  const handleRequestEmailChange = async (e) => {
    e?.preventDefault?.();
    const trimmedEmail = emailForm.newEmail.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      notificationService.warning("Email khÃ´ng há»£p lá»‡", "Vui lÃ²ng nháº­p Ä‘á»‹nh dáº¡ng email há»£p lá»‡.", { audience: "user" });
      return;
    }

    if (user?.email && trimmedEmail === user.email.toLowerCase()) {
      notificationService.warning("Email khÃ´ng Ä‘á»•i", "Email má»›i pháº£i khÃ¡c email hiá»‡n táº¡i.", { audience: "user" });
      return;
    }

    if (!emailForm.currentPassword) {
      notificationService.warning("Thiáº¿u máº­t kháº©u", "Vui lÃ²ng nháº­p máº­t kháº©u hiá»‡n táº¡i Ä‘á»ƒ xÃ¡c thá»±c danh tÃ­nh.", { audience: "user" });
      return;
    }

    try {
      setSavingField(true);
      const res = await customerApi.post("/api/user/request-email-change", {
        newEmail: trimmedEmail,
        currentPassword: emailForm.currentPassword,
      });
      if (res.data.success) {
        notificationService.success(
          "ÄÃ£ gá»­i mÃ£ xÃ¡c nháº­n",
          res.data.message || `MÃ£ OTP Ä‘Ã£ Ä‘Æ°á»£c gá»­i Ä‘áº¿n ${trimmedEmail}. Vui lÃ²ng kiá»ƒm tra há»™p thÆ°.`,
          { audience: "user" }
        );
        setEmailStep("otp");
        setEmailOtp("");
        setOtpCountdown(60);
      } else {
        notificationService.error(
          "KhÃ´ng thá»ƒ gá»­i mÃ£ xÃ¡c nháº­n",
          res.data.message || "Lá»—i khi yÃªu cáº§u Ä‘á»•i email. Vui lÃ²ng thá»­ láº¡i.",
          { audience: "user", priority: "high" }
        );
      }
    } catch (err) {
      notificationService.error(
        "KhÃ´ng thá»ƒ gá»­i mÃ£ xÃ¡c nháº­n",
        err.response?.data?.message || "Lá»—i khi yÃªu cáº§u Ä‘á»•i email. Vui lÃ²ng thá»­ láº¡i.",
        { audience: "user", priority: "high" }
      );
    } finally {
      setSavingField(false);
    }
  };

  const handleConfirmEmailChange = async (e) => {
    e?.preventDefault?.();
    const trimmedOtp = emailOtp.trim();
    if (!trimmedOtp || !/^\d{6}$/.test(trimmedOtp)) {
      notificationService.warning("MÃ£ OTP khÃ´ng há»£p lá»‡", "Vui lÃ²ng nháº­p Ä‘áº§y Ä‘á»§ 6 chá»¯ sá»‘ mÃ£ xÃ¡c nháº­n.", { audience: "user" });
      return;
    }

    try {
      setSavingField(true);
      const res = await customerApi.post("/api/user/confirm-email-change", {
        otp: trimmedOtp,
      });
      if (res.data.success) {
        setUser(res.data.data);
        notificationService.success("ThÃ nh cÃ´ng", "Cáº­p nháº­t email thÃ nh cÃ´ng!", { audience: "user" });
        setSubView("overview");
        setEmailStep("input");
        setEmailForm({ newEmail: "", currentPassword: "" });
        setEmailOtp("");
        setOtpCountdown(0);
      } else {
        notificationService.error(
          "XÃ¡c nháº­n tháº¥t báº¡i",
          res.data.message || "MÃ£ OTP khÃ´ng há»£p lá»‡ hoáº·c Ä‘Ã£ háº¿t háº¡n.",
          { audience: "user", priority: "high" }
        );
      }
    } catch (err) {
      notificationService.error(
        "XÃ¡c nháº­n tháº¥t báº¡i",
        err.response?.data?.message || "MÃ£ OTP khÃ´ng há»£p lá»‡ hoáº·c Ä‘Ã£ háº¿t háº¡n.",
        { audience: "user", priority: "high" }
      );
    } finally {
      setSavingField(false);
    }
  };

  const handleResendEmailOtp = async () => {
    if (otpCountdown > 0 || savingField) return;
    const trimmedEmail = emailForm.newEmail.trim().toLowerCase();
    try {
      setSavingField(true);
      const res = await customerApi.post("/api/user/request-email-change", {
        newEmail: trimmedEmail,
        currentPassword: emailForm.currentPassword,
      });
      if (res.data.success) {
        notificationService.success(
          "ÄÃ£ gá»­i láº¡i mÃ£",
          `MÃ£ OTP má»›i Ä‘Ã£ Ä‘Æ°á»£c gá»­i Ä‘áº¿n ${trimmedEmail}.`,
          { audience: "user" }
        );
        setOtpCountdown(60);
      } else {
        notificationService.error(
          "KhÃ´ng thá»ƒ gá»­i láº¡i mÃ£",
          res.data.message || "Lá»—i khi gá»­i láº¡i mÃ£ OTP.",
          { audience: "user", priority: "high" }
        );
      }
    } catch (err) {
      notificationService.error(
        "KhÃ´ng thá»ƒ gá»­i láº¡i mÃ£",
        err.response?.data?.message || "Lá»—i khi gá»­i láº¡i mÃ£ OTP.",
        { audience: "user", priority: "high" }
      );
    } finally {
      setSavingField(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (password.newPassword !== password.confirmPassword) {
      notificationService.warning("Máº­t kháº©u khÃ´ng khá»›p", "Máº­t kháº©u xÃ¡c nháº­n khÃ´ng khá»›p.", { audience: "user" });
      return;
    }
    if (password.newPassword.length < 8) {
      notificationService.warning("Máº­t kháº©u quÃ¡ ngáº¯n", "Máº­t kháº©u má»›i pháº£i cÃ³ Ã­t nháº¥t 8 kÃ½ tá»±.", { audience: "user" });
      return;
    }
    try {
      setSavingPassword(true);
      const res = await customerApi.put("/api/user/change-password", {
        currentPassword: password.currentPassword,
        newPassword: password.newPassword,
      });
      if (res.data.success) {
        notificationService.success(res.data.message || "Äá»•i máº­t kháº©u thÃ nh cÃ´ng", undefined, { audience: "user" });
        setPassword({
          currentPassword: "",
          newPassword: "",
          confirmPassword: "",
        });
      } else {
        notificationService.error(
          "KhÃ´ng thá»ƒ Ä‘á»•i máº­t kháº©u",
          res.data.message || "Lá»—i khi Ä‘á»•i máº­t kháº©u. Vui lÃ²ng kiá»ƒm tra láº¡i máº­t kháº©u hiá»‡n táº¡i.",
          { audience: "user", priority: "high", key: "profile-password-change" }
        );
      }
    } catch (err) {
      notificationService.error(
        "KhÃ´ng thá»ƒ Ä‘á»•i máº­t kháº©u",
        err.response?.data?.message || "Lá»—i khi Ä‘á»•i máº­t kháº©u. Vui lÃ²ng kiá»ƒm tra láº¡i máº­t kháº©u hiá»‡n táº¡i.",
        { audience: "user", priority: "high", key: "profile-password-change" }
      );
    } finally {
      setSavingPassword(false);
    }
  };

  if (!token) {
    return (
      <div className="profile-page">
        <EmptyState
          icon={LogIn}
          title="ÄÄƒng nháº­p Ä‘á»ƒ quáº£n lÃ½ tÃ i khoáº£n"
          description="ThÃ´ng tin tÃ i khoáº£n, Ä‘á»‹a chá»‰ nháº­n hÃ ng vÃ  cÃ i Ä‘áº·t báº£o máº­t náº±m trong tÃ i khoáº£n cá»§a báº¡n."
          actionLabel="ÄÄƒng nháº­p"
          onAction={() => setShowLogin(true)}
        />
      </div>
    );
  }

  return (
    <div className="profile-page">
      <div className="profile-layout-container">
        {/* Left Sidebar Menu (Catalog) */}
        <aside className="profile-sidebar" aria-label="Menu tÃ i khoáº£n">
          <nav className="profile-sidebar-nav" role="tablist">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={isActive}
                  className={`profile-sidebar-item ${isActive ? "active" : ""}`}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setSubView("overview");
                  }}
                >
                  <Icon size={18} className="profile-sidebar-icon" />
                  <span className="profile-sidebar-label">{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Main Content Area */}
        <main className="profile-main-content">
          {/* TAB 1: THÃ”NG TIN CÃ NHÃ‚N */}
          {activeTab === "info" && (
            <>
              {/* SUBVIEW 1: OVERVIEW SCREEN (Screenshot) */}
              {subView === "overview" && (
                <div className="profile-overview-view">
                  <h1 className="profile-page-title">ThÃ´ng tin cÃ¡ nhÃ¢n</h1>

                  <div className="profile-avatar-container">
                    <div className="profile-avatar-disc">
                      {user?.avatar ? (
                        <img
                          src={user.avatar}
                          alt={user?.name || "Avatar"}
                          className="profile-avatar-img"
                        />
                      ) : (
                        <div className="profile-avatar-default">
                          <User size={50} color="#ffffff" strokeWidth={1.8} />
                        </div>
                      )}
                      <button
                        type="button"
                        className="profile-avatar-badge-btn"
                        onClick={handleAvatarPick}
                        disabled={uploadingAvatar}
                        aria-label="Thay Ä‘á»•i áº£nh Ä‘áº¡i diá»‡n"
                        title="Thay Ä‘á»•i áº£nh Ä‘áº¡i diá»‡n"
                      >
                        {uploadingAvatar ? (
                          <Loader2 size={15} className="spin" />
                        ) : (
                          <Pencil size={15} color="#111827" />
                        )}
                      </button>
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={handleAvatarChange}
                    />
                  </div>

                  <div className="profile-list-section">
                    {/* Row 1: TÃªn */}
                    <div
                      className="profile-row-item"
                      onClick={() => {
                        const { firstName, lastName } = parseName(user?.name || "");
                        setNameState({ firstName, lastName });
                        setSubView("name");
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === "Enter" && setSubView("name")}
                    >
                      <div className="profile-row-text">
                        <span className="profile-row-label">TÃªn</span>
                        <span className="profile-row-value">{user?.name || "ChÆ°a thiáº¿t láº­p"}</span>
                      </div>
                      <ChevronRight size={20} className="profile-row-chevron" />
                    </div>

                    {/* Row 2: Sá»‘ Ä‘iá»‡n thoáº¡i */}
                    <div
                      className="profile-row-item"
                      onClick={() => {
                        setPhoneForm({ newPhone: "", currentPassword: "" });
                        setShowPhonePassword(false);
                        setPhoneOtp("");
                        setPhoneStep("input");
                        setPhoneOtpCountdown(0);
                        setSubView("phone");
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          setPhoneForm({ newPhone: "", currentPassword: "" });
                          setShowPhonePassword(false);
                          setPhoneOtp("");
                          setPhoneStep("input");
                          setPhoneOtpCountdown(0);
                          setSubView("phone");
                        }
                      }}
                    >
                      <div className="profile-row-text">
                        <span className="profile-row-label">Sá»‘ Ä‘iá»‡n thoáº¡i</span>
                        <div className="profile-row-value-group">
                          <span className="profile-row-value">
                            {user?.phone || "ChÆ°a thiáº¿t láº­p"}
                          </span>
                          {user?.phone ? (
                            user?.phoneVerified ? (
                              <span className="profile-status-icon verified" title="ÄÃ£ xÃ¡c minh">
                                <CheckCircle2 size={16} />
                              </span>
                            ) : (
                              <span className="profile-status-icon unverified" title="ChÆ°a xÃ¡c thá»±c">
                                <AlertTriangle size={16} />
                              </span>
                            )
                          ) : null}
                        </div>
                      </div>
                      <ChevronRight size={20} className="profile-row-chevron" />
                    </div>

                    {/* Row 3: Email */}
                    <div
                      className="profile-row-item"
                      onClick={() => {
                        setEmailForm({ newEmail: "", currentPassword: "" });
                        setShowEmailPassword(false);
                        setEmailOtp("");
                        setEmailStep("input");
                        setOtpCountdown(0);
                        setSubView("email");
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          setEmailForm({ newEmail: "", currentPassword: "" });
                          setShowEmailPassword(false);
                          setEmailOtp("");
                          setEmailStep("input");
                          setOtpCountdown(0);
                          setSubView("email");
                        }
                      }}
                    >
                      <div className="profile-row-text">
                        <span className="profile-row-label">Email</span>
                        <div className="profile-row-value-group">
                          <span className="profile-row-value">{user?.email || "ChÆ°a thiáº¿t láº­p"}</span>
                          <span className="profile-status-icon verified" title="ÄÃ£ xÃ¡c minh">
                            <CheckCircle2 size={16} />
                          </span>
                        </div>
                      </div>
                      <ChevronRight size={20} className="profile-row-chevron" />
                    </div>
                  </div>
                </div>
              )}

              {/* SUBVIEW 2: EDIT NAME SCREEN */}
              {subView === "name" && (
                <div className="profile-sub-view">
                  <button
                    type="button"
                    className="profile-back-action"
                    onClick={() => setSubView("overview")}
                  >
                    <ArrowLeft size={18} />
                    <span>Quay láº¡i</span>
                  </button>

                  <h1 className="profile-sub-title">TÃªn</h1>
                  <p className="profile-sub-desc">
                    ÄÃ¢y lÃ  tÃªn báº¡n muá»‘n ngÆ°á»i khÃ¡c sá»­ dá»¥ng khi Ä‘á» cáº­p Ä‘áº¿n báº¡n.
                  </p>

                  <form onSubmit={handleSaveName} className="profile-name-form">
                    <div className="profile-field-block">
                      <label htmlFor="pf-first-name" className="profile-field-label">
                        TÃªn
                      </label>
                      <div
                        className={`profile-input-box ${
                          isFirstNameFocused ? "is-focused" : "is-idle"
                        }`}
                      >
                        <input
                          id="pf-first-name"
                          type="text"
                          value={nameState.firstName}
                          onFocus={() => setIsFirstNameFocused(true)}
                          onBlur={() => setIsFirstNameFocused(false)}
                          onChange={(e) =>
                            setNameState((prev) => ({ ...prev, firstName: e.target.value }))
                          }
                          placeholder="Nháº­p tÃªn"
                          autoFocus
                        />
                        {nameState.firstName && (
                          <button
                            type="button"
                            className="profile-clear-circle"
                            onClick={() =>
                              setNameState((prev) => ({ ...prev, firstName: "" }))
                            }
                            aria-label="XÃ³a tÃªn"
                          >
                            <X size={12} strokeWidth={3} />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="profile-field-block">
                      <label htmlFor="pf-last-name" className="profile-field-label">
                        Há»
                      </label>
                      <div
                        className={`profile-input-box ${
                          isLastNameFocused ? "is-focused" : "is-idle"
                        }`}
                      >
                        <input
                          id="pf-last-name"
                          type="text"
                          value={nameState.lastName}
                          onFocus={() => setIsLastNameFocused(true)}
                          onBlur={() => setIsLastNameFocused(false)}
                          onChange={(e) =>
                            setNameState((prev) => ({ ...prev, lastName: e.target.value }))
                          }
                          placeholder="Nháº­p há»"
                        />
                        {nameState.lastName && (
                          <button
                            type="button"
                            className="profile-clear-circle"
                            onClick={() =>
                              setNameState((prev) => ({ ...prev, lastName: "" }))
                            }
                            aria-label="XÃ³a há»"
                          >
                            <X size={12} strokeWidth={3} />
                          </button>
                        )}
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="profile-btn-primary profile-btn-full"
                      disabled={savingField}
                    >
                      {savingField ? <Loader2 size={16} className="spin" /> : "Cáº­p nháº­t"}
                    </button>
                  </form>
                </div>
              )}

              {/* SUBVIEW 3: EDIT PHONE SCREEN (XÃ¡c thá»±c 2 bÆ°á»›c qua Email OTP) */}
              {subView === "phone" && (
                <div className="profile-sub-view">
                  <button
                    type="button"
                    className="profile-back-action"
                    onClick={() => {
                      setSubView("overview");
                      setPhoneStep("input");
                      setPhoneOtp("");
                    }}
                  >
                    <ArrowLeft size={18} />
                    <span>Quay láº¡i</span>
                  </button>

                  <h1 className="profile-sub-title">
                    {phoneStep === "input" ? "Äá»•i Sá»‘ Ä‘iá»‡n thoáº¡i" : "XÃ¡c thá»±c mÃ£ OTP"}
                  </h1>
                  <p className="profile-sub-desc">
                    {phoneStep === "input"
                      ? "Äá»ƒ báº£o vá»‡ an toÃ n tÃ i khoáº£n, vui lÃ²ng xÃ¡c nháº­n máº­t kháº©u hiá»‡n táº¡i. MÃ£ OTP xÃ¡c thá»±c sáº½ Ä‘Æ°á»£c gá»­i vá» email Ä‘Äƒng kÃ½ cá»§a báº¡n."
                      : `MÃ£ OTP xÃ¡c thá»±c 6 chá»¯ sá»‘ Ä‘Ã£ Ä‘Æ°á»£c gá»­i Ä‘áº¿n email tÃ i khoáº£n cá»§a báº¡n: ${user?.email}`}
                  </p>

                  <div className="profile-current-email-badge">
                    <span className="profile-current-email-label">Sá»‘ Ä‘iá»‡n thoáº¡i hiá»‡n táº¡i:</span>
                    <strong className="profile-current-email-value">{user?.phone || "ChÆ°a thiáº¿t láº­p"}</strong>
                  </div>

                  {phoneStep === "input" ? (
                    <form onSubmit={handleRequestPhoneChange} className="profile-phone-form">
                      <div className="profile-field-block">
                        <label htmlFor="pf-new-phone-input" className="profile-field-label">
                          Sá»‘ Ä‘iá»‡n thoáº¡i má»›i
                        </label>
                        <div className="profile-phone-input-row">
                          <div className="profile-country-dropdown-pill">
                            <span className="profile-country-code">VN</span>
                            <ChevronDown size={16} className="profile-country-arrow" />
                          </div>
                          <div className="profile-phone-field-wrap">
                            <input
                              id="pf-new-phone-input"
                              type="tel"
                              value={phoneForm.newPhone}
                              onChange={(e) =>
                                setPhoneForm((prev) => ({ ...prev, newPhone: e.target.value }))
                              }
                              placeholder="0912345678"
                              className="profile-phone-input"
                              autoFocus
                              required
                            />
                          </div>
                        </div>
                      </div>

                      <div className="profile-field-block">
                        <label htmlFor="pf-phone-password" className="profile-field-label">
                          Máº­t kháº©u hiá»‡n táº¡i
                        </label>
                        <div className="profile-email-input-wrap">
                          <input
                            id="pf-phone-password"
                            type={showPhonePassword ? "text" : "password"}
                            value={phoneForm.currentPassword}
                            onChange={(e) =>
                              setPhoneForm((prev) => ({ ...prev, currentPassword: e.target.value }))
                            }
                            placeholder="Nháº­p máº­t kháº©u hiá»‡n táº¡i cá»§a báº¡n"
                            className="profile-email-input"
                            required
                          />
                          <button
                            type="button"
                            className="profile-password-toggle-btn"
                            onClick={() => setShowPhonePassword((prev) => !prev)}
                            aria-label={showPhonePassword ? "áº¨n máº­t kháº©u" : "Hiá»‡n máº­t kháº©u"}
                          >
                            {showPhonePassword ? <EyeOff size={18} /> : <Eye size={18} />}
                          </button>
                        </div>
                        <p className="profile-helper-note">
                          MÃ£ xÃ¡c thá»±c sáº½ Ä‘Æ°á»£c gá»­i Ä‘áº¿n email Ä‘Äƒng kÃ½: {user?.email ? <strong>{user.email}</strong> : "cá»§a báº¡n"}
                        </p>
                      </div>

                      <button
                        type="submit"
                        className="profile-btn-primary"
                        disabled={savingField || !phoneForm.newPhone || !phoneForm.currentPassword}
                      >
                        {savingField ? <Loader2 size={16} className="spin" /> : "Gá»­i mÃ£ xÃ¡c minh"}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleConfirmPhoneChange} className="profile-phone-form">
                      <div className="profile-otp-card">
                        <div className="profile-otp-card-header">
                          <ShieldCheck size={24} className="profile-otp-card-icon" />
                          <div>
                            <div className="profile-otp-card-title">Kiá»ƒm tra há»™p thÆ° email</div>
                            <div className="profile-otp-card-subtitle">
                              ChÃºng tÃ´i Ä‘Ã£ gá»­i mÃ£ xÃ¡c nháº­n 6 sá»‘ Ä‘áº¿n email <strong>{user?.email}</strong> Ä‘á»ƒ xÃ¡c nháº­n Ä‘á»•i sang sá»‘ Ä‘iá»‡n thoáº¡i <strong>{phoneForm.newPhone}</strong>.
                            </div>
                          </div>
                        </div>

                        <div className="profile-field-block" style={{ marginTop: 18 }}>
                          <label htmlFor="pf-phone-otp" className="profile-field-label">
                            MÃ£ xÃ¡c nháº­n 6 chá»¯ sá»‘ (OTP)
                          </label>
                          <div className="profile-otp-input-wrap">
                            <input
                              id="pf-phone-otp"
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              maxLength={6}
                              value={phoneOtp}
                              onChange={(e) => setPhoneOtp(e.target.value.replace(/\D/g, ""))}
                              placeholder="000000"
                              className="profile-otp-input"
                              autoFocus
                              required
                            />
                          </div>
                          <p className="profile-helper-note" style={{ textAlign: "center", marginTop: 8 }}>
                            MÃ£ OTP cÃ³ hiá»‡u lá»±c trong vÃ²ng 10 phÃºt.
                          </p>
                        </div>
                      </div>

                      <div className="profile-otp-actions-row">
                        <button
                          type="submit"
                          className="profile-btn-primary"
                          disabled={savingField || phoneOtp.length !== 6}
                        >
                          {savingField ? <Loader2 size={16} className="spin" /> : "XÃ¡c nháº­n Ä‘á»•i sá»‘ Ä‘iá»‡n thoáº¡i"}
                        </button>

                        <div className="profile-otp-links">
                          {phoneOtpCountdown > 0 ? (
                            <span className="profile-resend-countdown">
                              Gá»­i láº¡i mÃ£ sau <strong>{phoneOtpCountdown}s</strong>
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="profile-btn-link"
                              onClick={handleResendPhoneOtp}
                              disabled={savingField}
                            >
                              <RotateCcw size={14} /> Gá»­i láº¡i mÃ£ OTP
                            </button>
                          )}

                          <button
                            type="button"
                            className="profile-btn-link secondary"
                            onClick={() => {
                              setPhoneStep("input");
                              setPhoneOtp("");
                            }}
                            disabled={savingField}
                          >
                            Äá»•i sá»‘ khÃ¡c
                          </button>
                        </div>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {/* SUBVIEW 4: EDIT EMAIL SCREEN (PhÆ°Æ¡ng Ã¡n B: 2 bÆ°á»›c báº£o máº­t) */}
              {subView === "email" && (
                <div className="profile-sub-view">
                  <button
                    type="button"
                    className="profile-back-action"
                    onClick={() => {
                      setSubView("overview");
                      setEmailStep("input");
                      setEmailOtp("");
                    }}
                  >
                    <ArrowLeft size={18} />
                    <span>Quay láº¡i</span>
                  </button>

                  <h1 className="profile-sub-title">
                    {emailStep === "input" ? "Äá»•i Ä‘á»‹a chá»‰ Email" : "XÃ¡c thá»±c mÃ£ OTP"}
                  </h1>
                  <p className="profile-sub-desc">
                    {emailStep === "input"
                      ? "Äá»ƒ báº£o vá»‡ an toÃ n tÃ i khoáº£n, vui lÃ²ng xÃ¡c nháº­n máº­t kháº©u hiá»‡n táº¡i. MÃ£ OTP xÃ¡c thá»±c sáº½ Ä‘Æ°á»£c gá»­i Ä‘áº¿n email má»›i."
                      : `MÃ£ OTP xÃ¡c thá»±c 6 chá»¯ sá»‘ Ä‘Ã£ Ä‘Æ°á»£c gá»­i Ä‘áº¿n email má»›i: ${emailForm.newEmail}`}
                  </p>

                  <div className="profile-current-email-badge">
                    <span className="profile-current-email-label">Email hiá»‡n táº¡i:</span>
                    <strong className="profile-current-email-value">{user?.email || "ChÆ°a thiáº¿t láº­p"}</strong>
                  </div>

                  {emailStep === "input" ? (
                    <form onSubmit={handleRequestEmailChange} className="profile-email-form">
                      <div className="profile-field-block">
                        <label htmlFor="pf-new-email-input" className="profile-field-label">
                          Email má»›i
                        </label>
                        <div className="profile-email-input-wrap">
                          <input
                            id="pf-new-email-input"
                            type="email"
                            value={emailForm.newEmail}
                            onChange={(e) =>
                              setEmailForm((prev) => ({ ...prev, newEmail: e.target.value }))
                            }
                            placeholder="nhapemailmoi@example.com"
                            className="profile-email-input"
                            autoFocus
                            required
                          />
                          <span className="profile-email-shield-icon" title="Email má»›i">
                            <Mail size={18} />
                          </span>
                        </div>
                      </div>

                      <div className="profile-field-block">
                        <label htmlFor="pf-email-password" className="profile-field-label">
                          Máº­t kháº©u hiá»‡n táº¡i
                        </label>
                        <div className="profile-email-input-wrap">
                          <input
                            id="pf-email-password"
                            type={showEmailPassword ? "text" : "password"}
                            value={emailForm.currentPassword}
                            onChange={(e) =>
                              setEmailForm((prev) => ({ ...prev, currentPassword: e.target.value }))
                            }
                            placeholder="Nháº­p máº­t kháº©u hiá»‡n táº¡i cá»§a báº¡n"
                            className="profile-email-input"
                            required
                          />
                          <button
                            type="button"
                            className="profile-password-toggle-btn"
                            onClick={() => setShowEmailPassword((prev) => !prev)}
                            aria-label={showEmailPassword ? "áº¨n máº­t kháº©u" : "Hiá»‡n máº­t kháº©u"}
                          >
                            {showEmailPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                          </button>
                        </div>
                        <p className="profile-helper-note">
                          XÃ¡c thá»±c máº­t kháº©u báº£o vá»‡ tÃ i khoáº£n trÆ°á»›c khi gá»­i mÃ£ xÃ¡c minh
                        </p>
                      </div>

                      <button
                        type="submit"
                        className="profile-btn-primary"
                        disabled={savingField || !emailForm.newEmail || !emailForm.currentPassword}
                      >
                        {savingField ? <Loader2 size={16} className="spin" /> : "Gá»­i mÃ£ xÃ¡c minh"}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleConfirmEmailChange} className="profile-email-form">
                      <div className="profile-otp-card">
                        <div className="profile-otp-card-header">
                          <ShieldCheck size={24} className="profile-otp-card-icon" />
                          <div>
                            <div className="profile-otp-card-title">Kiá»ƒm tra há»™p thÆ° Ä‘áº¿n</div>
                            <div className="profile-otp-card-subtitle">
                              ChÃºng tÃ´i Ä‘Ã£ gá»­i mÃ£ xÃ¡c nháº­n 6 sá»‘ Ä‘áº¿n <strong>{emailForm.newEmail}</strong>
                            </div>
                          </div>
                        </div>

                        <div className="profile-field-block" style={{ marginTop: 18 }}>
                          <label htmlFor="pf-email-otp" className="profile-field-label">
                            MÃ£ xÃ¡c nháº­n 6 chá»¯ sá»‘ (OTP)
                          </label>
                          <div className="profile-otp-input-wrap">
                            <input
                              id="pf-email-otp"
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              maxLength={6}
                              value={emailOtp}
                              onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, ""))}
                              placeholder="000000"
                              className="profile-otp-input"
                              autoFocus
                              required
                            />
                          </div>
                          <p className="profile-helper-note" style={{ textAlign: "center", marginTop: 8 }}>
                            MÃ£ OTP cÃ³ hiá»‡u lá»±c trong vÃ²ng 10 phÃºt.
                          </p>
                        </div>
                      </div>

                      <div className="profile-otp-actions-row">
                        <button
                          type="submit"
                          className="profile-btn-primary"
                          disabled={savingField || emailOtp.length !== 6}
                        >
                          {savingField ? <Loader2 size={16} className="spin" /> : "XÃ¡c nháº­n Ä‘á»•i email"}
                        </button>

                        <div className="profile-otp-links">
                          {otpCountdown > 0 ? (
                            <span className="profile-resend-countdown">
                              Gá»­i láº¡i mÃ£ sau <strong>{otpCountdown}s</strong>
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="profile-btn-link"
                              onClick={handleResendEmailOtp}
                              disabled={savingField}
                            >
                              <RotateCcw size={14} /> Gá»­i láº¡i mÃ£ OTP
                            </button>
                          )}

                          <button
                            type="button"
                            className="profile-btn-link secondary"
                            onClick={() => {
                              setEmailStep("input");
                              setEmailOtp("");
                            }}
                            disabled={savingField}
                          >
                            Äá»•i email khÃ¡c
                          </button>
                        </div>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </>
          )}

          {/* TAB 2: Äá»ŠA CHá»ˆ GIAO HÃ€NG */}
          {activeTab === "address" && (
            <AddressBookManager fullName={user?.name} onChange={handleAddressBookChange} />
          )}

          {/* TAB 3: Báº¢O Máº¬T (Äá»”I Máº¬T KHáº¨U) */}
          {activeTab === "security" && (
            <form className="profile-form" onSubmit={handleChangePassword}>
              <h2 className="profile-tab-section-title">Äá»•i máº­t kháº©u</h2>
              <div className="profile-field">
                <label htmlFor="pf-cur-pass">Máº­t kháº©u hiá»‡n táº¡i</label>
                <input
                  id="pf-cur-pass"
                  type="password"
                  value={password.currentPassword}
                  onChange={(e) =>
                    setPassword({ ...password, currentPassword: e.target.value })
                  }
                  placeholder="Nháº­p máº­t kháº©u hiá»‡n táº¡i"
                  autoComplete="current-password"
                />
              </div>
              <div className="profile-field">
                <label htmlFor="pf-new-pass">Máº­t kháº©u má»›i</label>
                <input
                  id="pf-new-pass"
                  type="password"
                  value={password.newPassword}
                  onChange={(e) =>
                    setPassword({ ...password, newPassword: e.target.value })
                  }
                  placeholder="Ãt nháº¥t 8 kÃ½ tá»±"
                  autoComplete="new-password"
                  aria-invalid={password.newPassword.length > 0 && password.newPassword.length < 8}
                  aria-describedby={
                    password.newPassword.length > 0 && password.newPassword.length < 8
                      ? "pf-new-pass-error"
                      : undefined
                  }
                />
                {password.newPassword && password.newPassword.length < 8 && (
                  <span
                    id="pf-new-pass-error"
                    className="profile-field-error"
                    role="alert"
                    style={{ color: "#ef4444", fontSize: "12px", marginTop: "4px" }}
                  >
                    Máº­t kháº©u má»›i pháº£i cÃ³ Ã­t nháº¥t 8 kÃ½ tá»±
                  </span>
                )}
              </div>
              <div className="profile-field">
                <label htmlFor="pf-confirm-pass">XÃ¡c nháº­n máº­t kháº©u má»›i</label>
                <input
                  id="pf-confirm-pass"
                  type="password"
                  value={password.confirmPassword}
                  onChange={(e) =>
                    setPassword({ ...password, confirmPassword: e.target.value })
                  }
                  placeholder="Nháº­p láº¡i máº­t kháº©u má»›i"
                  autoComplete="new-password"
                  aria-invalid={
                    !!(
                      password.newPassword &&
                      password.confirmPassword &&
                      password.newPassword !== password.confirmPassword
                    )
                  }
                  aria-describedby={
                    password.newPassword &&
                    password.confirmPassword &&
                    password.newPassword !== password.confirmPassword
                      ? "pf-confirm-pass-error"
                      : undefined
                  }
                />
                {password.newPassword &&
                  password.confirmPassword &&
                  password.newPassword !== password.confirmPassword && (
                    <span
                      id="pf-confirm-pass-error"
                      className="profile-field-error"
                      role="alert"
                      style={{ color: "#ef4444", fontSize: "12px", marginTop: "4px" }}
                    >
                      Máº­t kháº©u xÃ¡c nháº­n khÃ´ng khá»›p
                    </span>
                  )}
              </div>
              <button
                type="submit"
                className="profile-btn-primary"
                disabled={savingPassword}
              >
                {savingPassword ? "Äang lÆ°u..." : "Äá»•i máº­t kháº©u"}
              </button>
            </form>
          )}
        </main>
      </div>
    </div>
  );
};

export default Profile;
