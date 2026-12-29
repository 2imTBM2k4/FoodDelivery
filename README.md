# FoodDelivery

A full-stack food-delivery web platform (with a dedicated Shipper mobile app) supporting multi-restaurant ordering, merchant and multi-branch management, shipper dispatch and live tracking, online payments, and real-time order updates.

## Highlights

- **Multi-restaurant carts:** customers can keep independent carts per restaurant/branch and check out each cart separately.
- **Multi-branch merchants:** a merchant can manage one or more branches, shared menus, branch managers, operating hours, and delivery coverage.
- **Shipper delivery & live tracking:** road-distance delivery quotes, nearby shipper offer dispatch, GPS live tracking, and real-time order updates via Socket.IO.
- **Payments and finance:** supports cash on delivery (COD) and PayOS checkout (including on-demand payment verification), with wallet, withdrawal, refund, and payout workflows.
- **Authorization and auditability:** JWT authentication, role-based access control, ownership checks, rate limiting, validation, and append-only audit logs for privileged actions.

## Architecture

FoodDelivery is a monorepo with independently runnable API and web applications, an Expo Shipper mobile application, and shared packages.

```text
apps/
├── api/                 Express REST API and Socket.IO server
├── customer-web/        Customer-facing React web application
├── admin-web/           Administration web dashboard
├── restaurant-web/      Merchant and branch management web application
└── shipper-mobile/      Expo React Native shipper application
packages/
├── web-ui/              Shared web components and design tokens
├── contracts/           Shared TypeScript API and domain contracts
└── api-client/          Shared typed API helpers
```

The API uses a layered `Controller → Service → Repository` design:

- **Controllers** translate HTTP requests and responses.
- **Services** implement business rules, authorization, and orchestration.
- **Repositories** isolate Mongoose database access.

## Tech stack

| Area | Technologies |
| --- | --- |
| Backend | Node.js, Express, MongoDB, Mongoose, JWT, Joi, Socket.IO, Pino |
| Payments and integrations | PayOS, Cloudinary, Nodemailer, TrackAsia |
| Web | React 18, Vite, React Router, Axios, Leaflet, TrackAsia GL |
| Shipper Mobile | Expo, React Native, TypeScript, TanStack Query |
| Shared code | npm workspaces, shared contracts, API client, and web UI package |
| Quality | Vitest, Supertest, mongodb-memory-server, Node test runner, ESLint |
| Infrastructure | Docker, Docker Compose, Nginx, Vercel, Render |

## Local development

### Prerequisites

- Node.js `>=22.13.0`
- MongoDB instance, local or hosted
- Cloudinary credentials for uploads
- PayOS credentials for payment flows

### Install dependencies

```bash
npm install
npm install --prefix apps/api
npm install --prefix apps/customer-web
npm install --prefix apps/admin-web
npm install --prefix apps/restaurant-web
```

Create `apps/api/.env` from [`apps/api/.env.example`](apps/api/.env.example), then add the environment values needed for your local services. Create `.env` files for the web apps with at least:

```env
VITE_API_URL=http://localhost:4000
```

### Start applications

```bash
# API: http://localhost:4000
npm run dev --prefix apps/api

# Customer web
npm run dev --prefix apps/customer-web

# Admin web
npm run dev --prefix apps/admin-web

# Restaurant web
npm run dev --prefix apps/restaurant-web
```

The Shipper Expo app and shared TypeScript packages are defined as root npm workspaces:

```bash
npm run typecheck --workspace=@food-delivery/shipper-mobile
```

### Docker

```bash
docker compose up -d --build
```

## Verification

Run the checks relevant to the surface you change:

```bash
# API
npm run lint --prefix apps/api
npm test --prefix apps/api

# Customer web
npm test --prefix apps/customer-web
npm run lint --prefix apps/customer-web
npm run build --prefix apps/customer-web

# Admin web
npm test --prefix apps/admin-web
npm run lint --prefix apps/admin-web
npm run build --prefix apps/admin-web

# Restaurant web
npm run lint --prefix apps/restaurant-web
npm run build --prefix apps/restaurant-web

# Shared packages and Shipper mobile app
npm run mobile:typecheck
```

## Documentation

- [Vietnamese system architecture](docs/ARCHITECTURE.vi.md)
- [English system architecture](docs/ARCHITECTURE.en.md)
- [Render cron-job setup](docs/RENDER_CRON.vi.md)
