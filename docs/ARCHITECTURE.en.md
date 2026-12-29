# System Architecture — FoodDelivery

> **Version:** 2.0 (Shipper-only Web + Shipper Mobile)
> This document describes the **FoodDelivery** architecture as implemented in the current codebase.
> Vietnamese edition: [`ARCHITECTURE.vi.md`](./ARCHITECTURE.vi.md)

## Contents

1. [Project overview](#1-project-overview)
2. [Tech stack](#2-tech-stack)
3. [Folder structure](#3-folder-structure)
4. [System architecture](#4-system-architecture)
5. [Module breakdown](#5-module-breakdown)
6. [Authentication & Authorization](#6-authentication--authorization)
7. [Database & Multi-Branch](#7-database--multi-branch)
8. [API architecture](#8-api-architecture)
9. [Core business flows](#9-core-business-flows)
10. [Security & Deployment](#10-security--deployment)
11. [Testing & Coding conventions](#11-testing--coding-conventions)

---

## 1. Project overview

**FoodDelivery** is a multi-branch online food ordering and delivery platform powered by a **shipper fleet**, composed of **three web applications** (Customer, Restaurant/Merchant, Admin) and a **Shipper mobile application**.

### Users and applications

| Role | App | Primary goal |
|---|---|---|
| **Customer** (`user`) | `apps/customer-web/` — port 5173 | Discover nearby stores, order dishes, apply vouchers, pay (COD/PayOS/VNPay), track delivery, leave reviews |
| **Owner / Branch manager** (`restaurant_owner`, `merchant_owner`, `branch_manager`) | `apps/restaurant-web/` — port 5175 | Manage brands & branches, shared menus, branch availability, order fulfillment, revenue & withdrawals |
| **Administrator** (`admin`) | `apps/admin-web/` — port 5174 | Approve merchants/branches, manage users, shippers, vouchers, refunds, withdrawals, and audit logs |
| **Courier** (`shipper`) | `apps/shipper-mobile/` (Expo / React Native) | Go online, claim/decline orders, stream GPS location, complete deliveries, manage deposit & earnings wallets |

---

## 2. Tech stack

### Backend (`apps/api`)
- **Runtime & Framework:** Node.js (ES Modules), Express `^4.19.2`
- **Database:** MongoDB + Mongoose ODM (`^8.18.3`)
- **Auth & Security:** JWT (Access + SHA-256 hashed Refresh token), `bcrypt`, `Joi`, `express-rate-limit`, Cloudflare Turnstile
- **Realtime:** Socket.io (`^4.8.1`)
- **Media & Maps:** Multer + Cloudinary, TrackAsia Geocoding & Road Distance
- **Payments:** COD, PayOS (`@payos/node`), VNPay
- **Testing:** Vitest + Supertest + `mongodb-memory-server`

### Web Frontends (`apps/customer-web`, `apps/admin-web`, `apps/restaurant-web`)
- React `^18.2.0`, Vite `^5.2.0`, React Router v6, Axios, Leaflet / TrackAsia GL, Socket.io Client
- Shared tokens & UI primitives in `packages/web-ui` (`@food-delivery/web-ui`)

### Shipper Mobile (`apps/shipper-mobile`)
- Expo + React Native + TypeScript
- Shared domain types in `packages/contracts` (`@food-delivery/contracts`) and typed API client in `packages/api-client` (`@food-delivery/api-client`)

---

## 3. Folder structure

```
Source/
├── apps/
│   ├── api/                 Express API (Node.js, ES Modules)
│   │   ├── server.js        HTTP server, Socket.io, Cloudinary, background jobs
│   │   ├── app.js           Express app (middleware, routes) — isolated for tests
│   │   ├── config/          db.js, cloudinary.js, multer.js, fees.js
│   │   ├── controllers/     HTTP layer: read req, call service, return res
│   │   ├── services/        Business logic
│   │   ├── repositories/    Mongoose queries
│   │   ├── models/          Mongoose schemas (.cjs)
│   │   ├── routes/          Endpoint declarations + middleware
│   │   ├── validations/     Joi schemas per route
│   │   ├── middleware/      auth.js, validate.js, cache.js
│   │   ├── utils/           AppError, auditLog, geocode, distance, sendEmail, orderRealtime
│   │   ├── seeds/           Seed & migration scripts
│   │   └── tests/           unit/ · integration/ · flows/
│   ├── customer-web/        React web app — Customer
│   ├── restaurant-web/      React web app — Restaurant / Merchant
│   ├── admin-web/           React web app — Admin
│   └── shipper-mobile/      Expo React Native app — Shipper
├── packages/
│   ├── web-ui/              Shared design tokens, CSS, toasts & components (@food-delivery/web-ui)
│   ├── contracts/           Shared TypeScript contracts (@food-delivery/contracts)
│   └── api-client/          Typed API client for mobile (@food-delivery/api-client)
├── docs/                    Architecture docs, cron runbook & Postman collection
└── docker-compose.yml
```

---

## 4. System architecture

```mermaid
graph TB
    subgraph Clients["Clients"]
        U["Customer Web<br/>React · :5173"]
        R["Restaurant Web<br/>React · :5175"]
        A["Admin Web<br/>React · :5174"]
        S["Shipper Mobile<br/>Expo / React Native"]
    end

    subgraph Server["Backend · :4000"]
        EX["Express App"]
        IO["Socket.io"]
        subgraph Layers["Layered architecture"]
            CTRL["Controllers"]
            SVC["Services"]
            REPO["Repositories"]
        end
    end

    DB[("MongoDB")]

    subgraph Ext["External services"]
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

### Core principles
1. **Unidirectional layering:** `Controller → Service → Repository → Model`.
2. **Server owns money:** item prices, road-distance shipping fees, vouchers, and totals are always computed server-side from database records.
3. **Append-only audit trail:** privileged and financial actions are recorded in `AuditLog`.

---

## 5. Module breakdown

| Module | Primary responsibility |
|---|---|
| `user` | Registration/login, email verification, profile, address book, account locking, admin user management |
| `merchant` & `branch` | Merchant onboarding, approval/suspension, multi-branch management, `branch_manager` assignment, `$geoNear` nearby discovery |
| `restaurant` | Backward-compatible read endpoints and restaurant bank-account management |
| `food` | Brand-level dish CRUD, `optionGroups`, branch-level availability toggles |
| `cart` | Server-side cart, optimistic concurrency (`cartVersion`), single-branch cart constraint |
| `order` | Delivery quote, order placement (`COD`/`PAYOS`/`VNPAY`), PayOS reconciliation, revenue settlement |
| `shipper` | Shipper approval, online/GPS tracking, order claim/decline/delivery, assignment timeout expiry, account closure |
| `wallet`, `withdrawal`, `restaurantWithdrawal`, `refund` | Shipper deposit & earnings wallets, COD liability tracking, shipper/restaurant payouts, manual refunds |
| `voucher` | Item/shipping vouchers with atomic quota reservation and release |
| `orderReview` | Ordered review flow (shipper → dishes) |
| `audit` | Recording and querying privileged action logs |
| `config` | Exposes delivery fee configuration (`shipperRatePerKm`, `serviceFee`) |

---

## 6. Authentication & Authorization

- **Dual-token JWT:** Access token (30 minutes) and Refresh token (7 days, stored as SHA-256 hash with `select: false`).
- **Roles (`user.role`):** `"user" | "restaurant_owner" | "merchant_owner" | "branch_manager" | "shipper" | "admin"`.
- **Two-layer enforcement:** Route-level `authorize(...roles)` plus service-level resource ownership checks (deny by default, exempting only `admin`).

---

## 7. Database & Multi-Branch

The platform supports a **Merchant + multiple Branches** domain model covering both single-store (`individual`) and multi-outlet (`brand`) businesses:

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

- **Merchant:** `individual` (1 branch) or `brand` (≥ 2 branches), kept in sync via `syncMerchantBranchCount`.
- **Branch:** Stores GeoJSON `2dsphere` location, delivery radius, `pending | active | locked` status, `isOpen` flag, and `managerUserIds`.
- **Food:** Owned by `Merchant`, with `unavailableBranchIds` for per-branch stock control.
- **Order:** Stores price snapshots, `deliveryMethod: "shipper"`, `deliveryDistanceType: "road"`, payment state, `financialSnapshot`, and shipper fulfillment metadata.

---

## 8. API architecture

All endpoints live under `/api/<resource>` returning `{ success, data, message, pagination? }`.

| Group | Prefix | Access |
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

## 9. Core business flows

### 9.1 Shipper order lifecycle

```mermaid
stateDiagram-v2
    [*] --> pending_payment: PayOS / VNPay checkout
    [*] --> pending: COD / zero-payable voucher checkout
    pending_payment --> pending: Payment confirmed (IPN/Webhook/Reconcile)
    pending_payment --> cancelled: Cancelled / Payment failed
    pending --> preparing: Shipper accepts → Restaurant prepares
    preparing --> delivering: Shipper picks up order
    delivering --> delivered: Shipper completes delivery
    pending --> cancelled: Cancelled or shipper assignment timeout
    delivered --> [*]
    cancelled --> [*]
```

### 9.2 Delivery fee & Revenue split
- **Shipper fee:** `5,000 VND/km` by road distance (`SHIPPER_RATE_PER_KM` in `apps/api/config/fees.js`).
- **Service fee:** `0 VND` (`SERVICE_FEE`).
- **Revenue split:** Restaurant receives **80%** of `itemsPrice`, shipper earns **85%** of `shippingPrice`; for COD orders, COD liability is tracked in the shipper's earnings/deposit ledgers.

---

## 10. Security & Deployment

### Security
- **CORS:** Restricted to origins in `ALLOWED_ORIGINS`.
- **Rate limiting:** Separate limiters for `register`, `login`, recovery, and `refresh-token`.
- **Cloudflare Turnstile:** Protects registration and post-threshold login attempts via `TURNSTILE_ENABLED`, `TURNSTILE_SECRET_KEY`, and `TURNSTILE_EXPECTED_HOSTNAMES`.
- **Validation:** Joi with `stripUnknown: true` prevents mass assignment.
- **Bank-account encryption:** Bank account numbers for restaurants, shippers, and manual refunds are encrypted at rest; only the last 4 digits are exposed in API responses.

### Deployment (Docker Compose)
```bash
# Run web apps + API with Docker
docker compose up -d --build

# Rebuild API container after backend changes
docker compose up -d --build backend

# Health check
curl http://localhost:4000/api/health
```

---

## 11. Testing & Coding conventions

- **Backend tests (`apps/api`):** Vitest + Supertest + `mongodb-memory-server` (real in-memory MongoDB), split across `tests/unit/`, `tests/integration/`, and `tests/flows/`.
- **Web & Package tests:** Node test runner / Vitest for `packages/web-ui`, `packages/api-client`, `apps/customer-web`, `apps/admin-web`; TypeScript `tsc --noEmit` for `packages/contracts`, `packages/api-client`, and `apps/shipper-mobile`.
- **Conventions:** ES Modules in backend (`.cjs` for Mongoose models), React function components + hooks, page-prefixed CSS classes to avoid global collisions, and `AppError` for domain errors.
