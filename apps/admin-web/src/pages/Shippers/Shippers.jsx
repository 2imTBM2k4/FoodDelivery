import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronsUpDown,
  RefreshCw,
  Search,
  Truck,
  UserRound,
  X,
} from "lucide-react";
import { createPortal } from "react-dom";
import axios from "axios";
import { notificationService } from "@food-delivery/web-ui/utils/toast";
import "./Shippers.css";

const approvalLabel = {
  pending: "Chá» duyá»‡t",
  approved: "ÄÃ£ duyá»‡t",
  rejected: "Tá»« chá»‘i",
};

const operationalLabel = {
  offline: "Ngoáº¡i tuyáº¿n",
  available: "Sáºµn sÃ ng",
  assigned: "ÄÃ£ nháº­n Ä‘Æ¡n",
  delivering: "Äang giao",
};

const vehicleLabel = {
  motorbike: "Xe mÃ¡y",
  bicycle: "Xe Ä‘áº¡p",
  car: "Ã” tÃ´",
};

const SHIPPER_COLUMNS = [
  { key: "name", label: "Shipper" },
  { key: "vehicleType", label: "PhÆ°Æ¡ng tiá»‡n" },
  { key: "approvalStatus", label: "Duyá»‡t" },
  { key: "status", label: "Váº­n hÃ nh" },
  { key: "locationUpdatedAt", label: "GPS gáº§n nháº¥t" },
  { key: "currentOrder", label: "ÄÆ¡n hiá»‡n táº¡i" },
];

const collator = new Intl.Collator("vi", {
  numeric: true,
  sensitivity: "base",
});

const getShipperSortValue = (profile, key) => {
  const approvalRank = { pending: 0, approved: 1, rejected: 2 };
  const values = {
    name: profile.user?.name,
    vehicleType: vehicleLabel[profile.vehicleType] || profile.vehicleType,
    approvalStatus: approvalRank[profile.approvalStatus] ?? 9,
    status: operationalLabel[profile.status] || profile.status,
    locationUpdatedAt: profile.locationUpdatedAt
      ? new Date(profile.locationUpdatedAt).getTime()
      : 0,
    currentOrder: profile.currentOrder?.orderStatus || "",
  };

  return values[key] ?? "";
};

const compareValues = (first, second) => {
  if (typeof first === "number" && typeof second === "number") {
    return first - second;
  }
  return collator.compare(String(first), String(second));
};

const formatDateTime = (value) => {
  if (!value) return "N/A";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "N/A";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

const formatCurrency = (value) =>
  new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

const formatOrderAddress = (address) => {
  if (!address) return "N/A";
  return [address.address, address.city, address.state, address.country, address.zipCode]
    .filter(Boolean)
    .join(", ") || "N/A";
};

const authHeaders = () => ({
  Authorization: `Bearer ${localStorage.getItem("token")}`,
});

const DetailItem = ({ label, children, wide = false }) => (
  <div className={`shipper-detail-item${wide ? " shipper-detail-item--wide" : ""}`}>
    <dt>{label}</dt>
    <dd>{children ?? "N/A"}</dd>
  </div>
);

const SortIcon = ({ active, direction }) => {
  if (!active) return <ChevronsUpDown size={14} aria-hidden="true" />;
  return direction === "asc" ? (
    <ArrowUp size={14} aria-hidden="true" />
  ) : (
    <ArrowDown size={14} aria-hidden="true" />
  );
};

const Shippers = ({ url }) => {
  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [sortConfig, setSortConfig] = useState({
    key: "approvalStatus",
    direction: "asc",
  });
  const [selectedProfile, setSelectedProfile] = useState(null);
  const deferredQuery = useDeferredValue(query);
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const lastFocusedElementRef = useRef(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const response = await axios.get(`${url}/api/shippers`, {
        headers: authHeaders(),
      });
      setProfiles(response.data.data || []);
    } catch (error) {
      notificationService.error(
        "KhÃ´ng thá»ƒ táº£i danh sÃ¡ch Shipper",
        error.response?.data?.message || "Vui lÃ²ng kiá»ƒm tra káº¿t ná»‘i máº¡ng vÃ  thá»­ láº¡i.",
        {
          audience: "admin",
          priority: "high",
          key: "shippers-admin-load",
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

  const closeDetails = useCallback(() => {
    setSelectedProfile(null);
    requestAnimationFrame(() => lastFocusedElementRef.current?.focus());
  }, []);

  useEffect(() => {
    if (!selectedProfile) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        closeDetails();
        return;
      }

      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [closeDetails, selectedProfile]);

  const approve = async (profile, approvalStatus) => {
    try {
      setSavingId(profile._id);
      await axios.put(
        `${url}/api/shippers/${profile.user._id}/approval`,
        { approvalStatus },
        { headers: authHeaders() }
      );
      notificationService.success(
        approvalStatus === "approved" ? "ÄÃ£ duyá»‡t Shipper thÃ nh cÃ´ng" : "ÄÃ£ tá»« chá»‘i há»“ sÆ¡ Shipper",
        `Shipper ${profile.user?.name || ""} Ä‘Ã£ Ä‘Æ°á»£c cáº­p nháº­t.`,
        { audience: "admin", key: `shipper-approve-success-${profile.user._id}` }
      );
      await load();
    } catch (error) {
      notificationService.error(
        "KhÃ´ng thá»ƒ cáº­p nháº­t tráº¡ng thÃ¡i Shipper",
        error.response?.data?.message || "Lá»—i khi xá»­ lÃ½ phÃª duyá»‡t Shipper. Vui lÃ²ng thá»­ láº¡i.",
        {
          audience: "admin",
          priority: "high",
          key: `shipper-approval-${profile.user._id}`,
          actions: [{ label: "Thá»­ láº¡i", onClick: () => approve(profile, approvalStatus) }],
        }
      );
    } finally {
      setSavingId("");
    }
  };

  const visibleProfiles = useMemo(() => {
    const normalizedQuery = deferredQuery.trim().toLocaleLowerCase("vi-VN");
    const filtered = profiles.filter((profile) => {
      const searchableValues = [
        profile.user?.name,
        profile.user?.email,
        profile.user?.phone,
        vehicleLabel[profile.vehicleType],
        approvalLabel[profile.approvalStatus],
        operationalLabel[profile.status],
        profile.currentOrder?._id,
        profile.currentOrder?.orderStatus,
      ];
      const matchesQuery = searchableValues.some((value) =>
        String(value ?? "")
          .toLocaleLowerCase("vi-VN")
          .includes(normalizedQuery)
      );
      return (
        (filter === "all" || profile.approvalStatus === filter) &&
        (!normalizedQuery || matchesQuery)
      );
    });

    return [...filtered].sort((left, right) => {
      const comparison = compareValues(
        getShipperSortValue(left, sortConfig.key),
        getShipperSortValue(right, sortConfig.key)
      );
      if (comparison !== 0) {
        return sortConfig.direction === "asc" ? comparison : -comparison;
      }
      return new Date(right.createdAt || 0) - new Date(left.createdAt || 0);
    });
  }, [deferredQuery, filter, profiles, sortConfig]);

  const counts = useMemo(
    () =>
      profiles.reduce(
        (result, profile) => ({
          ...result,
          [profile.approvalStatus]: (result[profile.approvalStatus] || 0) + 1,
        }),
        {}
      ),
    [profiles]
  );

  const handleSort = (key) => {
    setSortConfig((current) => ({
      key,
      direction:
        current.key === key && current.direction === "asc" ? "desc" : "asc",
    }));
  };

  const openDetails = (profile, event) => {
    lastFocusedElementRef.current = event.currentTarget;
    setSelectedProfile(profile);
  };

  const bankAccount = selectedProfile?.bankAccount;
  const hasBankMetadata = bankAccount && Object.values(bankAccount).some(Boolean);
  const currentOrder = selectedProfile?.currentOrder;

  return (
    <section className="shipper-page" aria-labelledby="shippers-title">
      <header className="shipper-page-head">
        <div>
          <p className="shipper-eyebrow">Delivery operations</p>
          <h1 id="shippers-title">Shippers</h1>
          <p>Duyá»‡t tÃ i khoáº£n trÆ°á»›c khi há» cÃ³ thá»ƒ chia sáº» GPS vÃ  nháº­n Ä‘Æ¡n trong bÃ¡n kÃ­nh 3 km.</p>
        </div>
        <div className="shipper-head-actions">
          <div className="shipper-count" aria-live="polite">
            <Truck size={17} aria-hidden="true" />
            <span>{visibleProfiles.length} / {profiles.length} Shippers</span>
          </div>
          <button
            type="button"
            className="shipper-refresh"
            onClick={load}
            disabled={loading}
          >
            <RefreshCw size={16} aria-hidden="true" />
            LÃ m má»›i
          </button>
        </div>
      </header>

      <div className="shipper-toolbar">
        <label className="shipper-search">
          <Search size={18} aria-hidden="true" />
          <span className="sr-only">TÃ¬m Shipper</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="TÃ¬m tÃªn, email, sá»‘ Ä‘iá»‡n thoáº¡i, tráº¡ng thÃ¡iâ€¦"
            autoComplete="off"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="XÃ³a tÃ¬m kiáº¿m Shipper"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </label>
        <div className="shipper-filters" role="tablist" aria-label="Lá»c tráº¡ng thÃ¡i duyá»‡t">
          {["pending", "approved", "rejected", "all"].map((status) => (
            <button
              key={status}
              type="button"
              role="tab"
              aria-selected={filter === status}
              className={filter === status ? "active" : ""}
              onClick={() => setFilter(status)}
            >
              {status === "all" ? "Táº¥t cáº£" : approvalLabel[status]}
              <span>{status === "all" ? profiles.length : counts[status] || 0}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="shipper-table-card">
        {loading ? (
          <div className="shipper-state" role="status">Äang táº£i Shipperâ€¦</div>
        ) : visibleProfiles.length === 0 ? (
          <div className="shipper-state">
            <Truck size={26} aria-hidden="true" />
            <strong>{profiles.length === 0 ? "ChÆ°a cÃ³ Shipper" : "KhÃ´ng cÃ³ Shipper phÃ¹ há»£p"}</strong>
            <span>Thá»­ thay Ä‘á»•i tá»« khÃ³a tÃ¬m kiáº¿m hoáº·c bá»™ lá»c tráº¡ng thÃ¡i.</span>
          </div>
        ) : (
          <div className="shipper-table-wrap">
            <table className="shipper-table">
              <thead>
                <tr>
                  {SHIPPER_COLUMNS.map((column) => {
                    const active = sortConfig.key === column.key;
                    return (
                      <th
                        key={column.key}
                        scope="col"
                        aria-sort={
                          active
                            ? sortConfig.direction === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                      >
                        <button
                          type="button"
                          className={`shipper-sort${active ? " shipper-sort--active" : ""}`}
                          onClick={() => handleSort(column.key)}
                        >
                          <span>{column.label}</span>
                          <SortIcon active={active} direction={sortConfig.direction} />
                        </button>
                      </th>
                    );
                  })}
                  <th scope="col" className="shipper-table__actions-heading">Thao tÃ¡c</th>
                </tr>
              </thead>
              <tbody>
                {visibleProfiles.map((profile) => (
                  <tr
                    key={profile._id}
                    className="shipper-row"
                    tabIndex={0}
                    onClick={(event) => openDetails(profile, event)}
                    onKeyDown={(event) => {
                      if (
                        event.currentTarget === event.target &&
                        (event.key === "Enter" || event.key === " ")
                      ) {
                        event.preventDefault();
                        openDetails(profile, event);
                      }
                    }}
                  >
                    <td data-label="Shipper">
                      <button
                        type="button"
                        className="shipper-name-button"
                        aria-label={`Xem chi tiáº¿t ${profile.user?.name || "Shipper"}`}
                      >
                        {profile.user?.name || "KhÃ´ng rÃµ"}
                      </button>
                      <span>{profile.user?.email || "N/A"}</span>
                      <span>{profile.user?.phone || "ChÆ°a cÃ³ sá»‘ Ä‘iá»‡n thoáº¡i"}</span>
                    </td>
                    <td data-label="PhÆ°Æ¡ng tiá»‡n">
                      {vehicleLabel[profile.vehicleType] || profile.vehicleType || "N/A"}
                    </td>
                    <td data-label="Duyá»‡t">
                      <span className={`approval approval--${profile.approvalStatus}`}>
                        {approvalLabel[profile.approvalStatus] || profile.approvalStatus}
                      </span>
                    </td>
                    <td data-label="Váº­n hÃ nh">
                      <span className="shipper-operational-status">
                        {operationalLabel[profile.status] || profile.status || "N/A"}
                      </span>
                    </td>
                    <td data-label="GPS gáº§n nháº¥t">
                      {profile.locationUpdatedAt
                        ? formatDateTime(profile.locationUpdatedAt)
                        : "ChÆ°a gá»­i vá»‹ trÃ­"}
                    </td>
                    <td data-label="ÄÆ¡n hiá»‡n táº¡i">
                      {profile.currentOrder
                        ? `#${profile.currentOrder._id?.slice(-6).toUpperCase() || ""} Â· ${profile.currentOrder.orderStatus}`
                        : "KhÃ´ng cÃ³"}
                    </td>
                    <td
                      data-label="Thao tÃ¡c"
                      className="shipper-actions-cell"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {profile.approvalStatus === "pending" ? (
                        <div className="shipper-actions">
                          <button
                            type="button"
                            className="approve"
                            disabled={savingId === profile._id}
                            onClick={() => approve(profile, "approved")}
                          >
                            <Check size={15} aria-hidden="true" />
                            Duyá»‡t
                          </button>
                          <button
                            type="button"
                            className="reject"
                            disabled={savingId === profile._id}
                            onClick={() => approve(profile, "rejected")}
                          >
                            <X size={15} aria-hidden="true" />
                            Tá»« chá»‘i
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="review"
                          disabled={savingId === profile._id}
                          onClick={() =>
                            approve(
                              profile,
                              profile.approvalStatus === "approved" ? "rejected" : "approved"
                            )
                          }
                        >
                          {profile.approvalStatus === "approved" ? "Thu há»“i duyá»‡t" : "Duyá»‡t láº¡i"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedProfile && createPortal(
        <div className="shipper-modal-backdrop" onMouseDown={closeDetails}>
          <div
            ref={dialogRef}
            className="shipper-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="shipper-modal-title"
            aria-describedby="shipper-modal-description"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header className="shipper-modal__header">
              <div>
                <p className="shipper-eyebrow">Shipper details</p>
                <h2 id="shipper-modal-title">
                  {selectedProfile.user?.name || "Shipper"}
                </h2>
                <p id="shipper-modal-description">
                  ThÃ´ng tin quáº£n trá»‹ khÃ´ng nháº¡y cáº£m cá»§a tÃ i khoáº£n giao hÃ ng.
                </p>
              </div>
            </header>

            <div className="shipper-modal__body">
              <div className="shipper-detail-hero">
                <div className="shipper-detail-hero__placeholder" aria-hidden="true">
                  <UserRound size={32} />
                </div>
                <div>
                  <div className="shipper-detail-hero__status">
                    <span className={`approval approval--${selectedProfile.approvalStatus}`}>
                      {approvalLabel[selectedProfile.approvalStatus] || selectedProfile.approvalStatus}
                    </span>
                    <span className="shipper-operational-status">
                      {operationalLabel[selectedProfile.status] || selectedProfile.status || "N/A"}
                    </span>
                  </div>
                  <p>{selectedProfile.user?.email || "N/A"}</p>
                </div>
              </div>

              <section className="shipper-detail-section">
                <h3>ThÃ´ng tin chung</h3>
                <dl className="shipper-detail-grid">
                  <DetailItem label="Shipper profile ID">{selectedProfile._id}</DetailItem>
                  <DetailItem label="User ID">{selectedProfile.user?._id || "N/A"}</DetailItem>
                  <DetailItem label="Email">{selectedProfile.user?.email || "N/A"}</DetailItem>
                  <DetailItem label="Phone">{selectedProfile.user?.phone || "N/A"}</DetailItem>
                  <DetailItem label="Created at">{formatDateTime(selectedProfile.createdAt)}</DetailItem>
                  <DetailItem label="Updated at">{formatDateTime(selectedProfile.updatedAt)}</DetailItem>
                </dl>
              </section>

              <section className="shipper-detail-section">
                <h3>Váº­n hÃ nh</h3>
                <dl className="shipper-detail-grid">
                  <DetailItem label="Approval status">
                    {approvalLabel[selectedProfile.approvalStatus] || selectedProfile.approvalStatus}
                  </DetailItem>
                  <DetailItem label="Operational status">
                    {operationalLabel[selectedProfile.status] || selectedProfile.status || "N/A"}
                  </DetailItem>
                  <DetailItem label="Vehicle">
                    {vehicleLabel[selectedProfile.vehicleType] || selectedProfile.vehicleType || "N/A"}
                  </DetailItem>
                  <DetailItem label="User account status">
                    {selectedProfile.user?.locked ? "Locked" : "Active"}
                  </DetailItem>
                  <DetailItem label="Last GPS update">
                    {formatDateTime(selectedProfile.locationUpdatedAt)}
                  </DetailItem>
                  <DetailItem label="Current order">
                    {currentOrder?._id || "None"}
                  </DetailItem>
                </dl>
              </section>

              <section className="shipper-detail-section">
                <h3>ThÃ´ng tin ngÃ¢n hÃ ng</h3>
                {hasBankMetadata ? (
                  <dl className="shipper-detail-grid">
                    <DetailItem label="Bank name">{bankAccount.bankName || "N/A"}</DetailItem>
                    <DetailItem label="Account holder">{bankAccount.accountHolder || "N/A"}</DetailItem>
                    <DetailItem label="Account number">
                      {bankAccount.accountNumberLast4
                        ? `â€¢â€¢â€¢â€¢ ${bankAccount.accountNumberLast4}`
                        : "N/A"}
                    </DetailItem>
                    <DetailItem label="Updated at">{formatDateTime(bankAccount.updatedAt)}</DetailItem>
                  </dl>
                ) : (
                  <p className="shipper-detail-empty">ChÆ°a cÃ³ thÃ´ng tin ngÃ¢n hÃ ng.</p>
                )}
              </section>

              <section className="shipper-detail-section">
                <h3>ÄÆ¡n hiá»‡n táº¡i</h3>
                {currentOrder ? (
                  <dl className="shipper-detail-grid">
                    <DetailItem label="Order ID">{currentOrder._id}</DetailItem>
                    <DetailItem label="Status">{currentOrder.orderStatus || "N/A"}</DetailItem>
                    <DetailItem label="Total">{formatCurrency(currentOrder.totalPrice)}</DetailItem>
                    <DetailItem label="Recipient">
                      {currentOrder.shippingAddress?.fullName || "N/A"}
                    </DetailItem>
                    <DetailItem label="Phone">
                      {currentOrder.shippingAddress?.phone || "N/A"}
                    </DetailItem>
                    <DetailItem label="Delivery address" wide>
                      {formatOrderAddress(currentOrder.shippingAddress)}
                    </DetailItem>
                  </dl>
                ) : (
                  <p className="shipper-detail-empty">Shipper chÆ°a cÃ³ Ä‘Æ¡n hiá»‡n táº¡i.</p>
                )}
              </section>
            </div>

            <footer className="shipper-modal__footer">
              <button ref={closeButtonRef} type="button" onClick={closeDetails}>
                Close
              </button>
            </footer>
          </div>
        </div>,
        document.body
      )}
    </section>
  );
};

export default Shippers;
