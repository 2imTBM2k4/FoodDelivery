# Tài liệu Kiến trúc Hệ thống — FoodDelivery

> **Phiên bản:** 2.0 (Shipper-only Web + Shipper Mobile)
> Tài liệu này mô tả kiến trúc hệ thống **FoodDelivery** đúng theo mã nguồn hiện tại.
> Bản tiếng Anh: [`ARCHITECTURE.en.md`](./ARCHITECTURE.en.md)

## Mục lục

1. [Tổng quan dự án](#1-tổng-quan-dự-án)
2. [Công nghệ sử dụng](#2-công-nghệ-sử-dụng)
3. [Cấu trúc thư mục](#3-cấu-trúc-thư-mục)
4. [Kiến trúc hệ thống](#4-kiến-trúc-hệ-thống)
5. [Phân tích module](#5-phân-tích-module)
6. [Xác thực & Phân quyền](#6-xác-thực--phân-quyền)
7. [Cơ sở dữ liệu & Multi-Branch](#7-cơ-sở-dữ-liệu--multi-branch)
8. [Kiến trúc API](#8-kiến-trúc-api)
9. [Luồng nghiệp vụ chính](#9-luồng-nghiệp-vụ-chính)
10. [Bảo mật & Triển khai](#10-bảo-mật--triển-khai)
11. [Kiểm thử & Quy tắc code](#11-kiểm-thử--quy-tắc-code)

---

## 1. Tổng quan dự án

**FoodDelivery** là nền tảng đặt và giao đồ ăn trực tuyến đa chi nhánh, vận hành qua đội ngũ **shipper** kết hợp **3 ứng dụng web** (Khách hàng, Nhà hàng/Thương hiệu, Quản trị) và **ứng dụng di động cho Shipper**.

### Người dùng và ứng dụng

| Vai trò | Ứng dụng | Mục tiêu chính |
|---|---|---|
| **Khách hàng** (`user`) | `apps/customer-web/` — cổng 5173 | Tìm quán gần, đặt món, áp voucher, thanh toán (COD/PayOS/VNPay), theo dõi giao hàng, đánh giá |
| **Chủ quán / Quản lý chi nhánh** (`restaurant_owner`, `merchant_owner`, `branch_manager`) | `apps/restaurant-web/` — cổng 5175 | Quản lý thương hiệu & chi nhánh, thực đơn, xử lý đơn hàng, theo dõi doanh thu & rút tiền |
| **Quản trị viên** (`admin`) | `apps/admin-web/` — cổng 5174 | Duyệt merchant/chi nhánh, quản lý người dùng, shipper, voucher, hoàn tiền, rút tiền, nhật ký kiểm toán |
| **Tài xế giao hàng** (`shipper`) | `apps/shipper-mobile/` (Expo / React Native) | Bật trực tuyến, nhận đơn, cập nhật vị trí GPS, giao hàng, quản lý ký quỹ & ví thu nhập |

---

## 2. Công nghệ sử dụng

### Backend (`apps/api`)
- **Runtime & Framework:** Node.js (ES Modules), Express `^4.19.2`
- **Database:** MongoDB + Mongoose ODM (`^8.18.3`)
- **Auth & Security:** JWT (Access + Refresh token hash SHA-256), `bcrypt`, `Joi`, `express-rate-limit`, Cloudflare Turnstile
- **Realtime:** Socket.io (`^4.8.1`)
- **Media & Maps:** Multer + Cloudinary, TrackAsia Geocoding / Road Distance
- **Payments:** COD, PayOS (`@payos/node`), VNPay
- **Testing:** Vitest + Supertest + `mongodb-memory-server`

### Frontend Web (`apps/customer-web`, `apps/admin-web`, `apps/restaurant-web`)
- React `^18.2.0`, Vite `^5.2.0`, React Router v6, Axios, Leaflet / TrackAsia GL, Socket.io Client
- Shared UI tokens & components trong `packages/web-ui` (`@food-delivery/web-ui`)

### Shipper Mobile (`apps/shipper-mobile`)
- Expo + React Native + TypeScript
- Shared domain types trong `packages/contracts` (`@food-delivery/contracts`) và typed API client trong `packages/api-client` (`@food-delivery/api-client`)

---

## 3. Cấu trúc thư mục

```
Source/
├── apps/
│   ├── api/                 API Express (Node.js, ES Modules)
│   │   ├── server.js        HTTP server, Socket.io, Cloudinary, background jobs
│   │   ├── app.js           Express app (middleware, routes) — tách riêng để test
│   │   ├── config/          db.js, cloudinary.js, multer.js, fees.js
│   │   ├── controllers/     Tầng HTTP: đọc req, gọi service, trả res
│   │   ├── services/        Nghiệp vụ cốt lõi
│   │   ├── repositories/    Truy vấn Mongoose
│   │   ├── models/          Schema Mongoose (.cjs)
│   │   ├── routes/          Khai báo endpoint + middleware
│   │   ├── validations/     Schema Joi cho từng route
│   │   ├── middleware/      auth.js, validate.js, cache.js
│   │   ├── utils/           AppError, auditLog, geocode, distance, sendEmail, orderRealtime
│   │   ├── seeds/           Script seed & migration
│   │   └── tests/           unit/ · integration/ · flows/
│   ├── customer-web/        React web app — Khách hàng
│   ├── restaurant-web/      React web app — Chủ quán / Chi nhánh
│   ├── admin-web/           React web app — Quản trị hệ thống
│   └── shipper-mobile/      Expo React Native app — Shipper
├── packages/
│   ├── web-ui/              Design tokens, CSS, toast, shared UI components (@food-delivery/web-ui)
│   ├── contracts/           Shared TypeScript contracts (@food-delivery/contracts)
│   └── api-client/          Typed API client cho mobile (@food-delivery/api-client)
├── docs/                    Tài liệu kiến trúc, cron & Postman collection
└── docker-compose.yml
```

---

## 4. Kiến trúc hệ thống

```mermaid
graph TB
    subgraph Clients["Ứng dụng Client"]
        U["Customer Web<br/>React · :5173"]
        R["Restaurant Web<br/>React · :5175"]
        A["Admin Web<br/>React · :5174"]
        S["Shipper Mobile<br/>Expo / React Native"]
    end

    subgraph Server["Backend · :4000"]
        EX["Express App"]
        IO["Socket.io"]
        subgraph Layers["Kiến trúc phân tầng"]
            CTRL["Controllers"]
            SVC["Services"]
            REPO["Repositories"]
        end
    end

    DB[("MongoDB")]

    subgraph Ext["Dịch vụ ngoài"]
        CLD["Cloudinary"]
        TA["TrackAsia"]
        PO["PayOS / VNPay"]
        CF["Cloudflare Turnstile"]
        MAIL["SMTP / Nodemailer"]
    end

    U -->|"REST/JSON"| EX
    R -->|"REST/JSON"| EX
    A -->|"REST/JSON"| EX
    S -->|"REST/JSON"| EX
    U & R & S <-.->|"WebSocket"| IO

    EX --> CTRL --> SVC --> REPO --> DB
    SVC --> CLD & TA & PO & CF & MAIL
```

### Nguyên tắc cốt lõi
1. **Phân tầng một chiều:** `Controller → Service → Repository → Model`.
2. **Server là nguồn sự thật về tiền:** giá món, phí giao hàng theo km đường bộ, voucher và tổng tiền luôn được tính toán phía server từ DB.
3. **Audit trail chỉ ghi thêm:** mọi thao tác nhạy cảm đều được ghi vào `AuditLog`.

---

## 5. Phân tích module

| Module | Trách nhiệm chính |
|---|---|
| `user` | Đăng ký/đăng nhập, xác thực email, hồ sơ, sổ địa chỉ, khóa tài khoản, quản trị user |
| `merchant` & `branch` | Đăng ký thương hiệu, phê duyệt/đình chỉ, quản lý đa chi nhánh, gán `branch_manager`, tìm chi nhánh gần (`$geoNear`) |
| `restaurant` | Tương thích ngược các endpoint đọc & cấu hình tài khoản ngân hàng |
| `food` | CRUD món ăn theo thương hiệu, nhóm tùy chọn (`optionGroups`), bật/tắt hết món theo từng chi nhánh |
| `cart` | Giỏ hàng phía server, optimistic concurrency (`cartVersion`), ràng buộc 1 chi nhánh/giỏ |
| `order` | Báo giá (`quote`), đặt đơn (`COD`/`PAYOS`/`VNPAY`), hoàn tất đơn, đối soát PayOS, chia doanh thu |
| `shipper` | Duyệt hồ sơ shipper, trực tuyến/GPS, nhận/từ chối/giao đơn, hết hạn đơn quá giờ, đóng tài khoản |
| `wallet`, `withdrawal`, `restaurantWithdrawal`, `refund` | Ký quỹ shipper, ví thu nhập & công nợ COD, yêu cầu rút tiền shipper & nhà hàng, hoàn tiền thủ công |
| `voucher` | Quản lý mã giảm giá (items/shipping), giữ chỗ và hoàn trả quota nguyên tử |
| `orderReview` | Đánh giá đơn hàng theo trình tự (shipper → món ăn) |
| `audit` | Ghi và tra cứu nhật ký kiểm toán |
| `config` | Trả về cấu hình phí giao hàng shipper (`shipperRatePerKm`, `serviceFee`) |

---

## 6. Xác thực & Phân quyền

- **JWT hai tầng:** Access token (30 phút) và Refresh token (7 ngày, lưu hash SHA-256 với `select: false`).
- **Vai trò (`user.role`):** `"user" | "restaurant_owner" | "merchant_owner" | "branch_manager" | "shipper" | "admin"`.
- **Kiểm soát 2 tầng:** Middleware `authorize(...roles)` tại route kết hợp kiểm tra quyền sở hữu tài nguyên trong tầng service (mặc định từ chối, chỉ miễn trừ `admin`).

---

## 7. Cơ sở dữ liệu & Multi-Branch

Hệ thống hỗ trợ mô hình **Merchant + nhiều Branch** (cả hộ kinh doanh `individual` và chuỗi thương hiệu `brand`):

```mermaid
erDiagram
    USER ||--o| MERCHANT : "ownerUserId"
    USER ||--o{ BRANCH : "managerUserIds"
    MERCHANT ||--|{ BRANCH : "merchantId"
    MERCHANT ||--|{ FOOD : "merchantId"
    BRANCH ||--o{ CART : "branchId"
    BRANCH ||--o{ ORDER : "branchId"
    USER ||--o{ ORDER : "customer / shipper"
    USER ||--o| SHIPPER_PROFILE : "shipper"
    USER ||--o{ AUDIT_LOG : "actor"
```

- **Merchant:** `individual` (1 chi nhánh) hoặc `brand` (≥ 2 chi nhánh), tự động đồng bộ qua `syncMerchantBranchCount`.
- **Branch:** Lưu tọa độ GeoJSON `2dsphere`, bán kính phục vụ, trạng thái `pending | active | locked`, cờ `isOpen`, danh sách `managerUserIds`.
- **Food:** Thuộc `Merchant`, hỗ trợ `unavailableBranchIds` để bật/tắt hết món độc lập cho từng chi nhánh.
- **Order:** Lưu snapshot giá món, `deliveryMethod: "shipper"`, `deliveryDistanceType: "road"`, thông tin thanh toán, `financialSnapshot`, trạng thái giao hàng shipper.

---

## 8. Kiến trúc API

Mọi endpoint nằm dưới `/api/<resource>` với định dạng JSON thống nhất `{ success, data, message, pagination? }`.

| Nhóm | Prefix | Quyền chính |
|---|---|---|
| User & Auth | `/api/user` | Public (rate-limited) / Authenticated / Admin |
| Address Book | `/api/address-book` | Authenticated |
| Merchant | `/api/merchant` | Public (`/:slug/public`) / `merchant_owner` / `admin` |
| Branch | `/api/branch` | Public (`/nearby`, `/list`, `/:id`) / `merchant_owner` / `branch_manager` / `admin` |
| Restaurant (Legacy) | `/api/restaurant` | Public read / Owner bank-account |
| Food | `/api/food` | Public read / `merchant_owner` / `admin` |
| Cart | `/api/cart` | Authenticated |
| Order | `/api/order` | Authenticated / Role-scoped |
| Shipper | `/api/shippers` | `shipper` / `admin` |
| Wallet & Withdrawals | `/api/wallet`, `/api/withdrawals`, `/api/restaurant-withdrawals` | `shipper` / `merchant_owner` / `admin` |
| Refunds | `/api/refunds` | Authenticated / `admin` |
| Vouchers | `/api/vouchers` | Authenticated / `admin` |
| Reviews | `/api/order-reviews` | Public food reviews / Customer |
| Audit & Config | `/api/audit`, `/api/config`, `/api/health` | Role-scoped / Public |

---

## 9. Luồng nghiệp vụ chính

### 9.1 Vòng đời đơn hàng Shipper

```mermaid
stateDiagram-v2
    [*] --> pending_payment: Đặt đơn PayOS / VNPay
    [*] --> pending: Đặt đơn COD / Voucher 0đ
    pending_payment --> pending: Thanh toán thành công (IPN/Webhook/Reconcile)
    pending_payment --> cancelled: Hủy / Thanh toán thất bại
    pending --> preparing: Shipper nhận đơn → Nhà hàng chuẩn bị
    preparing --> delivering: Shipper lấy hàng tại quán
    delivering --> delivered: Shipper hoàn tất giao hàng
    pending --> cancelled: Khách/quán hủy hoặc quá hạn tìm shipper
    delivered --> [*]
    cancelled --> [*]
```

### 9.2 Phí giao hàng & Chia doanh thu
- **Phí giao shipper:** `5.000đ/km` theo khoảng cách đường bộ (`SHIPPER_RATE_PER_KM` trong `apps/api/config/fees.js`).
- **Phí dịch vụ:** `0đ` (`SERVICE_FEE`).
- **Chia doanh thu:** Nhà hàng nhận **80%** tiền món (`itemsPrice`), shipper nhận **85%** phí giao hàng (`shippingPrice`); đối với đơn COD, công nợ COD được ghi nhận vào ví thu nhập/ký quỹ của shipper.

---

## 10. Bảo mật & Triển khai

### Bảo mật
- **CORS:** Chỉ cho phép origin trong `ALLOWED_ORIGINS`.
- **Rate limiting:** Giới hạn riêng biệt cho `register`, `login`, recovery và `refresh-token`.
- **Cloudflare Turnstile:** Bảo vệ đăng ký và đăng nhập sau ngưỡng lỗi, cấu hình qua `TURNSTILE_ENABLED`, `TURNSTILE_SECRET_KEY`, `TURNSTILE_EXPECTED_HOSTNAMES`.
- **Validation:** Joi với `stripUnknown: true` chặn mass-assignment.
- **Mã hóa thông tin ngân hàng:** Số tài khoản ngân hàng của nhà hàng, shipper và yêu cầu hoàn tiền được mã hóa trước khi lưu DB, chỉ trả về 4 số cuối cho client.

### Triển khai (Docker Compose)
```bash
# Chạy toàn hệ thống web + API bằng Docker
docker compose up -d --build

# Rebuild riêng API sau khi sửa code backend
docker compose up -d --build backend

# Kiểm tra sức khỏe API
curl http://localhost:4000/api/health
```

---

## 11. Kiểm thử & Quy tắc code

- **Backend tests (`apps/api`):** Vitest + Supertest + `mongodb-memory-server` (không mock DB), gồm `tests/unit/`, `tests/integration/`, `tests/flows/`.
- **Web & Package tests:** Node test runner / Vitest cho `packages/web-ui`, `packages/api-client`, `apps/customer-web`, `apps/admin-web`; TypeScript `tsc --noEmit` cho `packages/contracts`, `packages/api-client`, `apps/shipper-mobile`.
- **Quy tắc code:** ES Modules cho backend (ngoại lệ model dùng `.cjs`), React function components + hooks, CSS class gắn tiền tố theo trang để tránh xung đột toàn cục, dùng `AppError` cho lỗi nghiệp vụ.
