import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  BadgeDollarSign,
  Ban,
  Bike,
  Building2,
  CheckCircle2,
  CircleDollarSign,
  ShoppingBag,
  Star,
  Store,
  UserRoundX,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatVND } from "@food-delivery/web-ui/utils/money";
import ActionTable from "./components/ActionTable";
import ChartCard from "./components/ChartCard";
import FilterBar from "./components/FilterBar";
import KpiCard from "./components/KpiCard";
import TrendChart from "./components/TrendChart";
import {
  dashboardPeriods,
  dashboardRegions,
} from "./dashboardContract";
import { sortTimeSeries } from "./dashboardData";
import "./Dashboard.css";

const STATUS_COLORS = {
  pending: "var(--warning)",
  preparing: "var(--accent-color)",
  delivering: "#af52de",
  delivered: "var(--success)",
  cancelled: "var(--danger)",
};

const periodLabelFor = (period) =>
  dashboardPeriods.find((option) => option.value === period)?.label ||
  "HÃ´m nay";

const regionLabelFor = (region) =>
  dashboardRegions.find((option) => option.value === region)?.label || region;

const formatDate = (value) =>
  new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(value));

const formatTime = (value) =>
  new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(value));

const Dashboard = ({ url }) => {
  const navigate = useNavigate();
  const requestIdRef = useRef(0);
  const [period, setPeriod] = useState("today");
  const [region, setRegion] = useState("all");
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);

  const loadDashboard = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setLoadError("");

    try {
      const token = localStorage.getItem("token");
      if (!token) throw new Error("Missing admin token");
      const response = await axios.get(`${url}/api/admin/dashboard`, {
        params: { period, region },
        headers: { Authorization: `Bearer ${token}` },
        timeout: 10000,
      });
      if (requestId !== requestIdRef.current) return;
      if (!response.data?.success || !response.data?.data) {
        throw new Error(response.data?.message || "KhÃ´ng thá»ƒ táº£i dá»¯ liá»‡u dashboard.");
      }
      setSnapshot(response.data.data);
      setLastUpdated(new Date(response.data.data.generatedAt));
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      console.error("Dashboard load error:", error);
      setLoadError(
        error.response?.data?.message || error?.message || "KhÃ´ng thá»ƒ táº£i dá»¯ liá»‡u dashboard. Vui lÃ²ng thá»­ láº¡i."
      );
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [period, region, url]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const periodLabel = periodLabelFor(period);
  const hourlyOrders = sortTimeSeries(snapshot?.hourlyOrders || []).map(
    (point) => ({
      ...point,
      hourLabel: `${new Date(point.timestamp).getUTCHours()}h`,
    })
  );
  const peakOrders = Math.max(0, ...hourlyOrders.map((point) => point.value));
  const actionStatus = loading ? "loading" : loadError ? "error" : "ready";
  const actions = snapshot?.actions || {
    unassignedOrders: [],
    pendingApprovals: [],
    recentCancellations: [],
    complaints: [],
  };

  const unassignedColumns = [
    {
      key: "orderId",
      label: "MÃ£ Ä‘Æ¡n",
      render: (row) => <strong className="table-order-id">{row.orderId}</strong>,
    },
    { key: "merchant", label: "Merchant" },
    {
      key: "region",
      label: "Khu vá»±c",
      render: (row) => regionLabelFor(row.region),
    },
    {
      key: "waitingMinutes",
      label: "Thá»i gian chá»",
      render: (row) => (
        <span className="waiting-time">{row.waitingMinutes} phÃºt</span>
      ),
    },
    {
      key: "actions",
      label: "HÃ nh Ä‘á»™ng",
      render: () => (
        <div className="table-actions">
          <button type="button" onClick={() => navigate("/orders")}>
            Äiá»u phá»‘i
          </button>
          <button type="button" className="is-danger" disabled title="Sáº¯p ra máº¯t">
            Há»§y
          </button>
        </div>
      ),
    },
  ];

  const approvalColumns = [
    { key: "name", label: "TÃªn" },
    {
      key: "entityType",
      label: "Loáº¡i",
      render: (row) => (
        <span className="entity-type-badge">{row.entityType}</span>
      ),
    },
    {
      key: "registeredAt",
      label: "NgÃ y Ä‘Äƒng kÃ½",
      render: (row) => formatDate(row.registeredAt),
    },
    {
      key: "actions",
      label: "HÃ nh Ä‘á»™ng",
      render: () => (
        <div className="table-actions">
          <button type="button" disabled title="Sáº¯p ra máº¯t">
            Duyá»‡t
          </button>
          <button type="button" className="is-danger" disabled title="Sáº¯p ra máº¯t">
            Tá»« chá»‘i
          </button>
        </div>
      ),
    },
  ];

  const cancellationColumns = [
    {
      key: "orderId",
      label: "MÃ£ Ä‘Æ¡n",
      render: (row) => <strong className="table-order-id">{row.orderId}</strong>,
    },
    { key: "reason", label: "LÃ½ do há»§y" },
    {
      key: "cancelledBy",
      label: "Ai há»§y",
      render: (row) => <span className="cancelled-by">{row.cancelledBy}</span>,
    },
    {
      key: "cancelledAt",
      label: "Thá»i gian",
      render: (row) => formatTime(row.cancelledAt),
    },
  ];

  const complaintColumns = [
    {
      key: "orderId",
      label: "MÃ£ Ä‘Æ¡n",
      render: (row) => <strong className="table-order-id">{row.orderId}</strong>,
    },
    {
      key: "rating",
      label: "Rating",
      render: (row) => (
        <span className="rating-badge" aria-label={`${row.rating} trÃªn 5 sao`}>
          <Star size={14} fill="currentColor" aria-hidden="true" />
          {row.rating}/5
        </span>
      ),
    },
    { key: "content", label: "Ná»™i dung" },
    {
      key: "actions",
      label: "HÃ nh Ä‘á»™ng",
      render: () => (
        <div className="table-actions">
          <button type="button" disabled title="Sáº¯p ra máº¯t">
            Xem
          </button>
          <button type="button" disabled title="Sáº¯p ra máº¯t">
            Pháº£n há»“i
          </button>
        </div>
      ),
    },
  ];

  const lastUpdatedLabel = lastUpdated
    ? new Intl.DateTimeFormat("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
      }).format(lastUpdated)
    : "";

  return (
    <main className="dashboard">
      <header className="dashboard-header">
        <div>
          <span className="dashboard-eyebrow">Operational dashboard</span>
          <h1>Trung tÃ¢m váº­n hÃ nh</h1>
          <p>Há»‡ thá»‘ng hÃ´m nay cÃ³ Ä‘ang cháº¡y á»•n, vÃ  cáº§n xá»­ lÃ½ viá»‡c gÃ¬ ngay?</p>
        </div>
        <span className="dashboard-source-badge">
          {snapshot?.source === "api" ? "Dá»¯ liá»‡u váº­n hÃ nh Â· Live" : "Dá»¯ liá»‡u váº­n hÃ nh"}
        </span>
      </header>

      <FilterBar
        period={period}
        region={region}
        periods={dashboardPeriods}
        regions={dashboardRegions}
        onPeriodChange={setPeriod}
        onRegionChange={setRegion}
        onRefresh={loadDashboard}
        refreshing={loading}
        lastUpdated={lastUpdatedLabel}
      />

      {loadError && !snapshot && (
        <div className="dashboard-global-error" role="alert">
          <strong>KhÃ´ng thá»ƒ táº£i dashboard.</strong>
          <span>{loadError}</span>
          <button type="button" onClick={loadDashboard}>
            Thá»­ láº¡i
          </button>
        </div>
      )}

      <section className="dashboard-grid dashboard-kpi-grid" aria-label="Chá»‰ sá»‘ váº­n hÃ nh">
        <KpiCard
          title={`ÄÆ¡n ${periodLabel.toLowerCase()}`}
          value={(snapshot?.kpis.orders.total || 0).toLocaleString("vi-VN")}
          description={`${snapshot?.kpis.orders.successful || 0} thÃ nh cÃ´ng Â· ${snapshot?.kpis.orders.cancelled || 0} há»§y`}
          trendPercent={snapshot?.kpis.orders.trendPercent || 0}
          icon={ShoppingBag}
          loading={loading && !snapshot}
        />
        <KpiCard
          title={`GMV ${periodLabel.toLowerCase()}`}
          value={formatVND(snapshot?.kpis.gmv.value || 0)}
          description="Tá»•ng giÃ¡ trá»‹ hÃ ng hÃ³a"
          trendPercent={snapshot?.kpis.gmv.trendPercent || 0}
          icon={BadgeDollarSign}
          loading={loading && !snapshot}
          valueClassName="kpi-card__value--compact"
        />
        <KpiCard
          title="TÃ i xáº¿ Online"
          value={`${snapshot?.kpis.driversOnline.online || 0} / ${snapshot?.kpis.driversOnline.total || 0}`}
          description="Äang sáºµn sÃ ng nháº­n Ä‘Æ¡n"
          trendPercent={snapshot?.kpis.driversOnline.trendPercent || 0}
          icon={Bike}
          loading={loading && !snapshot}
        />
        <KpiCard
          title="Merchant Online"
          value={`${snapshot?.kpis.merchantsOnline.online || 0} / ${snapshot?.kpis.merchantsOnline.total || 0}`}
          description="Äang má»Ÿ nháº­n Ä‘Æ¡n"
          trendPercent={snapshot?.kpis.merchantsOnline.trendPercent || 0}
          icon={Store}
          loading={loading && !snapshot}
        />
        <KpiCard
          title="ÄÆ¡n chÆ°a cÃ³ tÃ i xáº¿"
          value={(snapshot?.kpis.unassignedOrders.value || 0).toLocaleString("vi-VN")}
          description="ÄÆ¡n Ä‘ang chá» Ä‘iá»u phá»‘i"
          trendPercent={snapshot?.kpis.unassignedOrders.trendPercent || 0}
          icon={UserRoundX}
          tone={snapshot?.kpis.unassignedOrders.value > 0 ? "danger" : "default"}
          loading={loading && !snapshot}
        />
        <KpiCard
          title="Tá»· lá»‡ há»§y Ä‘Æ¡n"
          value={`${snapshot?.kpis.cancellationRate.value || 0}%`}
          description="Cáº£nh bÃ¡o vÆ°á»£t ngÆ°á»¡ng theo dÃµi"
          trendPercent={snapshot?.kpis.cancellationRate.trendPercent || 0}
          icon={Ban}
          tone="danger"
          tooltip={snapshot?.kpis.cancellationRate.tooltip}
          loading={loading && !snapshot}
        />
      </section>

      <section className="dashboard-grid dashboard-chart-grid" aria-label="Biá»ƒu Ä‘á»“ váº­n hÃ nh">
        <ChartCard
          title={`ÄÆ¡n hÃ ng theo giá» (${periodLabel})`}
          subtitle="PhÃ¢n bá»• khá»‘i lÆ°á»£ng Ä‘Æ¡n theo khung giá»"
          loading={loading && !snapshot}
          error={loadError}
          onRetry={loadDashboard}
          summary={`Giá» cao Ä‘iá»ƒm cÃ³ ${peakOrders} Ä‘Æ¡n.`}
          headerAside={
            <span className="peak-hour-legend">
              <span aria-hidden="true" /> Giá» cao Ä‘iá»ƒm
            </span>
          }
        >
          <ResponsiveContainer width="100%" height={320}>
            <BarChart
              data={hourlyOrders}
              margin={{ top: 12, right: 8, left: -18, bottom: 0 }}
            >
              <CartesianGrid stroke="var(--border-color)" strokeDasharray="4 4" />
              <XAxis
                dataKey="hourLabel"
                interval={2}
                tickLine={false}
                axisLine={false}
                tick={{ fill: "var(--text-secondary)", fontSize: 12 }}
              />
              <YAxis
                allowDecimals={false}
                tickLine={false}
                axisLine={false}
                tick={{ fill: "var(--text-secondary)", fontSize: 12 }}
              />
              <Tooltip
                cursor={{ fill: "var(--accent-light)" }}
                formatter={(value) => [`${value} Ä‘Æ¡n`, "Sá»‘ Ä‘Æ¡n"]}
                labelFormatter={(label) => `Khung giá» ${label}`}
                contentStyle={{
                  background: "var(--card-bg)",
                  border: "1px solid var(--border-color)",
                  borderRadius: 10,
                  color: "var(--text-color)",
                }}
              />
              <Bar dataKey="value" name="Sá»‘ Ä‘Æ¡n" radius={[6, 6, 0, 0]}>
                {hourlyOrders.map((point) => (
                  <Cell
                    key={point.timestamp}
                    fill={
                      point.value === peakOrders && peakOrders > 0
                        ? "var(--warning)"
                        : "var(--accent-color)"
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Tráº¡ng thÃ¡i Ä‘Æ¡n hÃ ng"
          subtitle={`Theo bá»™ lá»c ${periodLabel.toLowerCase()}`}
          loading={loading && !snapshot}
          error={loadError}
          onRetry={loadDashboard}
          summary={`CÃ³ ${snapshot?.kpis.orders.cancelled || 0} Ä‘Æ¡n bá»‹ há»§y.`}
        >
          <ResponsiveContainer width="100%" height={320}>
            <PieChart>
              <Pie
                data={snapshot?.orderStatuses || []}
                dataKey="value"
                nameKey="label"
                cx="50%"
                cy="46%"
                innerRadius={66}
                outerRadius={98}
                paddingAngle={2}
              >
                {(snapshot?.orderStatuses || []).map((status) => (
                  <Cell
                    key={status.key}
                    fill={STATUS_COLORS[status.key] || "var(--text-muted)"}
                    stroke="var(--card-bg)"
                    strokeWidth={2}
                  />
                ))}
              </Pie>
              <Tooltip
                formatter={(value, name) => [`${value} Ä‘Æ¡n`, name]}
                contentStyle={{
                  background: "var(--card-bg)",
                  border: "1px solid var(--border-color)",
                  borderRadius: 10,
                  color: "var(--text-color)",
                }}
              />
              <Legend
                verticalAlign="bottom"
                iconType="circle"
                formatter={(value) => (
                  <span className={value === "Cancelled" ? "legend-cancelled" : ""}>
                    {value}
                  </span>
                )}
              />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
      </section>

      <section className="dashboard-section-heading">
        <div>
          <span className="dashboard-eyebrow">Æ¯u tiÃªn xá»­ lÃ½</span>
          <h2>Danh sÃ¡ch cáº§n hÃ nh Ä‘á»™ng</h2>
        </div>
        <p>CÃ¡c ngoáº¡i lá»‡ váº­n hÃ nh má»›i nháº¥t theo bá»™ lá»c hiá»‡n táº¡i.</p>
      </section>

      <section className="dashboard-grid dashboard-actions-grid">
        <ActionTable
          title="ÄÆ¡n chÆ°a gÃ¡n tÃ i xáº¿ (>15 phÃºt)"
          rows={actions.unassignedOrders}
          columns={unassignedColumns}
          status={actionStatus}
          error={loadError}
          onRetry={loadDashboard}
        />
        <ActionTable
          title="Merchant/TÃ i xáº¿ chá» duyá»‡t"
          rows={actions.pendingApprovals}
          columns={approvalColumns}
          status={actionStatus}
          error={loadError}
          onRetry={loadDashboard}
        />
        <ActionTable
          title="ÄÆ¡n há»§y gáº§n Ä‘Ã¢y"
          rows={actions.recentCancellations}
          columns={cancellationColumns}
          status={actionStatus}
          error={loadError}
          onRetry={loadDashboard}
        />
        <ActionTable
          title="ÄÃ¡nh giÃ¡ xáº¥u / Khiáº¿u náº¡i má»›i nháº¥t"
          rows={actions.complaints}
          columns={complaintColumns}
          status={actionStatus}
          error={loadError}
          onRetry={loadDashboard}
        />
      </section>

      <section className="dashboard-grid dashboard-trend-grid">
        <ChartCard
          title="GMV & ÄÆ¡n hÃ ng 7 ngÃ y qua"
          subtitle="GMV theo trá»¥c trÃ¡i Â· ÄÆ¡n hoÃ n thÃ nh theo trá»¥c pháº£i"
          className="chart-card--full"
          loading={loading && !snapshot}
          error={loadError}
          onRetry={loadDashboard}
          summary="Biá»ƒu Ä‘á»“ káº¿t há»£p GMV vÃ  sá»‘ Ä‘Æ¡n hoÃ n thÃ nh trong báº£y ngÃ y gáº§n nháº¥t."
        >
          <TrendChart data={snapshot?.trend7d || []} />
        </ChartCard>
      </section>

      <section className="lifetime-stats" aria-labelledby="lifetime-stats-title">
        <div className="lifetime-stats__header">
          <div>
            <span className="dashboard-eyebrow">ToÃ n thá»i gian</span>
            <h2 id="lifetime-stats-title">Lifetime Stats</h2>
          </div>
          <span>Dá»¯ liá»‡u API hiá»‡n táº¡i, cÃ³ mock fallback</span>
        </div>
        <div className="lifetime-stats__grid">
          <div>
            <Users size={18} aria-hidden="true" />
            <span>Tá»•ng ngÆ°á»i dÃ¹ng</span>
            <strong>
              {(snapshot?.lifetimeStats.totalUsers || 0).toLocaleString("vi-VN")}
            </strong>
          </div>
          <div>
            <Building2 size={18} aria-hidden="true" />
            <span>Tá»•ng nhÃ  hÃ ng</span>
            <strong>
              {(snapshot?.lifetimeStats.totalRestaurants || 0).toLocaleString(
                "vi-VN"
              )}
            </strong>
          </div>
          <div>
            <CheckCircle2 size={18} aria-hidden="true" />
            <span>ÄÆ¡n hoÃ n thÃ nh</span>
            <strong>
              {(snapshot?.lifetimeStats.totalCompletedOrders || 0).toLocaleString(
                "vi-VN"
              )}
            </strong>
          </div>
          <div>
            <CircleDollarSign size={18} aria-hidden="true" />
            <span>Doanh thu ná»n táº£ng</span>
            <strong>
              {formatVND(snapshot?.lifetimeStats.totalPlatformRevenue || 0)}
            </strong>
          </div>
        </div>
      </section>
    </main>
  );
};

export default Dashboard;
