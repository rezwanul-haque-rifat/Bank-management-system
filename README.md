# FRL Bank - Digital Banking Web App

A full-stack online banking experience built with **React + Vite**, **Express**, and **PostgreSQL (Neon)**. It brings the original desktop/ATM business logic into a responsive web app with modern features: OTP-verified cash operations, instant transfers, scheduled payments, card controls, notifications, and analytics.

![React](https://img.shields.io/badge/React-18-61dafb?logo=react&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-336791?logo=postgresql&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)
![License](https://img.shields.io/badge/license-private-lightgrey)

---

## Table of contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Available scripts](#available-scripts)
- [Demo account](#demo-account)
- [API overview](#api-overview)
- [Database](#database)
- [Security model](#security-model)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)
- [License](#license)

---

## Features

### Banking
- 3-step account application (`signup` → `signuptwo` → `signupthree`)
- Card number + PIN sign-in with server-side session validation
- Deposit, cash withdrawal, fast cash, and instant FRL-to-FRL transfers
- 2-step e-mail OTP verification for deposits and withdrawals (Gmail SMTP)
- Full statement with search, type filters, date range, sorting, pagination, and CSV export
- Printable transaction receipts with reference numbers
- 4-digit PIN change that immediately invalidates older sessions

### Real-world features
- **Beneficiaries** — save, edit, and remove trusted payees
- **Scheduled transfers** — future-dated transfers executed by a background worker
- **Bill payments** — utilities, mobile top-up, TV, education, insurance, and more
- **Card controls** — freeze/unfreeze, daily and monthly limits, contactless/online toggles
- **In-app notifications** — transfer, deposit, bill, card, and scheduled-transfer alerts
- **Low-balance alerts** — warn when the balance drops below a chosen threshold
- **Analytics** — cash-flow charts, spending categories, daily activity, top counterparties
- **Profile & security centre** — contact details, sign-in history, notification preferences
- **Support centre** — FAQs and support ticket history

### UX & engineering
- Responsive sidebar with mobile bottom navigation
- Dark and light themes with persistence
- Loading skeletons, empty states, toasts, and accessible modals
- Route-level code splitting (charts load only when needed)
- Helmet security headers, rate limiting, and `no-store` API caching
- Parameterised SQL, transactional money movement, row locking, and savepoints
- Additive database migrations that leave the legacy desktop schema untouched

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, React Router 7, Vite 6, Recharts, Lucide, hand-written CSS design system |
| Backend | Node.js 22, Express 4, JWT, Helmet, express-rate-limit |
| Database | PostgreSQL 14+ (tested on Neon), `pg` connection pool |
| Tooling | npm workspaces-by-script, Vite build, Node's built-in test runner |

---

## Project structure

```
Bank-management-system/
├─ backend/                  # Express API (deployed as its own Vercel project)
│  ├─ app.js                 # Express app, security, static hosting, errors
│  ├─ index.js               # Server entry: listen + background worker
│  ├─ init.js                # Lazy, cached DB/schema bootstrap
│  ├─ db.js                  # PostgreSQL pool from DATABASE_URL
│  ├─ env.js                 # Loads backend/.env
│  ├─ auth.js                # JWT signing + session validation
│  ├─ helpers.js             # Validation, amounts, IDs, dates
│  ├─ ledger.js              # Balance, debits, transfers, limits, reads
│  ├─ mailer.js              # Gmail SMTP OTP delivery + dev fallback
│  ├─ notify.js              # Notification helper
│  ├─ schema.js              # Additive migrations
│  ├─ scheduler.js           # Scheduled-transfer worker
│  ├─ vercel.json            # Cron config for the API project
│  ├─ tests/                 # API unit tests (validation, IDs, money)
│  └─ routes/
│     ├─ auth.routes.js
│     ├─ account.routes.js
│     ├─ banking.routes.js
│     ├─ transactions.routes.js
│     ├─ features.routes.js
│     └─ cron.routes.js
├─ frontend/                 # React client (deployed as its own Vercel project)
│  ├─ src/
│  │  ├─ pages/              # Login, Signup, Dashboard, Transactions, ...
│  │  ├─ components/         # AppShell, UI primitives, toasts, charts
│  │  ├─ api.js              # Fetch client + CSV download
│  │  ├─ auth.jsx            # Auth context
│  │  ├─ theme.jsx           # Dark/light theme
│  │  └─ styles.css          # Design system + responsive rules
│  ├─ tests/                 # Client unit tests (formatting utilities)
│  ├─ index.html
│  ├─ vite.config.js         # Dev server + /api proxy to the backend
│  └─ vercel.json            # Client (Vite/SPA) config
├─ scripts/dev.mjs           # Runs backend + frontend together
├─ package.json              # Orchestrator scripts (no dependencies)
└─ README.md
```

`frontend/` and `backend/` are fully independent packages: each has its own `package.json`, lockfile, `node_modules`, and `.env`. The root package only wires them together.

---

## Getting started

### Requirements

- Node.js **22+**
- A PostgreSQL **14+** database (Neon works out of the box)
- Internet access for the cloud database

### 1. Install dependencies

```bash
git clone https://github.com/rezwanul-haque-rifat/Bank-management-system.git
cd Bank-management-system
npm run install:all
```

### 2. Configure environment

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Then set at least `DATABASE_URL` and `JWT_SECRET` in `backend/.env`. See [Environment variables](#environment-variables).

### 3. Run in development

```bash
npm run dev
```

| Service | URL |
| --- | --- |
| Frontend | http://localhost:5173 |
| API | http://localhost:5000/api |

`npm run dev` starts both processes. Vite proxies `/api` to Express, so open the app through Vite during development. You can also run the two services separately:

```bash
npm run dev:server   # API only
npm run dev:client   # Vite only
```

### 4. Production build

```bash
npm run build
npm start
```

The app and API are both served from **http://localhost:5000** (Express serves `frontend/dist` and the API).

### 5. Run tests

```bash
npm test
```

Unit tests use Node's built-in test runner: `backend/tests` covers validation, IDs, and money helpers, and `frontend/tests` covers formatting utilities.

---

## Environment variables

### `backend/.env`

```dotenv
# PostgreSQL connection string (Neon or any PostgreSQL 14+)
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require

# Long random string. Changing it signs out every existing session.
JWT_SECRET=replace-with-a-long-random-string

# API port
PORT=5000

# Optional: connection pool size (default 10)
PG_POOL_MAX=10

# Gmail SMTP account used to deliver Deposit / Withdraw OTP codes.
# Use a Google App Password, not the normal account password.
SMTP_USER=your-address@gmail.com
SMTP_APP_PASSWORD=your-16-character-app-password

# Optional: comma-separated list of allowed browser origins.
CORS_ORIGIN=

# Optional: protects the scheduled-transfer worker endpoint.
CRON_SECRET=replace-with-a-long-random-string
```

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Yes | `channel_binding` is stripped automatically because `node-postgres` does not understand it; SSL stays enabled. |
| `JWT_SECRET` | Yes | Use a long random value. Rotating it invalidates all sessions. |
| `PORT` | No | Defaults to `5000`. |
| `PG_POOL_MAX` | No | Defaults to `10`. Use `3` on serverless hosts. |
| `SMTP_USER` / `SMTP_APP_PASSWORD` | No* | Gmail address + App Password for OTP e-mail. *Required in production. |
| `CORS_ORIGIN` | No | Comma-separated allow-list. Leave empty for same-origin hosting. |
| `CRON_SECRET` | No | Required on Vercel to protect `/api/cron/scheduled-transfers`. |

> **OTP fallback:** locally, if SMTP is missing or delivery fails, the code is printed as `[DEV EMAIL] OTP for ...` and returned as `devOtp` so testing is never blocked. In production (`VERCEL` / `NODE_ENV=production`) this fallback is disabled — the API returns `502` and the code is never logged or echoed.

### `frontend/.env`

```dotenv
# Only needed when the API is on a different origin.
VITE_API_URL=https://your-api.example.com/api
```

Leave `VITE_API_URL` unset for local development (Vite proxies `/api` to `http://127.0.0.1:5000`) and for single-server hosting.

---

## Available scripts

| Command | Effect |
| --- | --- |
| `npm run install:all` | Install both packages |
| `npm run dev` | Run API + Vite dev server together |
| `npm run dev:server` | API only (`backend`, port 5000) |
| `npm run dev:client` | Vite only (port 5173) |
| `npm run build` | Build the client into `frontend/dist` |
| `npm start` | Serve the built client + API from Express |
| `npm test` | Run both test suites |
| `npm run check` | Syntax-check the backend entry point |

---

## Demo account

| Field | Value |
| --- | --- |
| Card | `1409962997389380` |
| PIN | `6` |

The login page has a **Try the demo account** shortcut that fills the form.

> New accounts receive a generated 16-digit card number and a unique 4-digit PIN.

---

## API overview

All routes are prefixed with `/api`. Protected routes require `Authorization: Bearer <token>`.

### Auth & onboarding

| Method | Route | Description |
| --- | --- | --- |
| `POST` | `/auth/login` | Card + PIN sign-in |
| `GET` | `/account` | Current account and card summary |
| `POST` | `/signup/personal` | Application step 1 |
| `POST` | `/signup/additional` | Application step 2 |
| `POST` | `/signup/account` | Application step 3, creates card + PIN |

### Money movement

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/balance` | Available balance |
| `POST` | `/deposit` | Deposit with payment method, mobile number, e-mail OTP, and wallet PIN |
| `POST` | `/withdraw` | Withdraw cash (max TK 20,000) with payment method, mobile number, and e-mail OTP |
| `POST` | `/banking/send-otp` | Send a 5-minute Deposit/Withdraw verification code |
| `POST` | `/fastcash` | Preset withdrawal |
| `POST` | `/transfer` | Instant transfer, optional beneficiary save |
| `POST` | `/pin` | Change PIN and rotate the session |
| `GET` | `/bills` | Bill categories and payment history |
| `POST` | `/bills/pay` | Pay a bill |

### Statement & insights

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/transactions` | Filtered, paginated statement |
| `GET` | `/transactions/export` | CSV download |
| `GET` | `/dashboard` | Summary, charts, recent activity, notifications |
| `GET` | `/analytics?months=6` | Monthly/daily/category analytics |

### Self-service

| Method | Route | Description |
| --- | --- | --- |
| `GET/POST` | `/beneficiaries` | List and add beneficiaries |
| `PATCH/DELETE` | `/beneficiaries/:id` | Edit or remove |
| `GET/POST` | `/scheduled` | List and create scheduled transfers |
| `DELETE` | `/scheduled/:id` | Cancel a scheduled transfer |
| `GET` | `/cards` | Card controls |
| `POST` | `/cards/status` | Freeze/unfreeze |
| `POST` | `/cards/limits` | Update daily/monthly limits |
| `PATCH` | `/cards/channels` | Contactless/online toggles |
| `GET/PATCH` | `/profile` | Contact details |
| `GET/PATCH` | `/preferences` | Theme, alerts, low-balance threshold |
| `GET` | `/security/events` | Recent sign-in history |
| `GET/POST` | `/support` | Support tickets |
| `GET` | `/notifications` | Notification feed |
| `POST` | `/notifications/read-all` | Mark all read |
| `POST` | `/notifications/:id/read` | Mark one read |
| `DELETE` | `/notifications/:id` | Delete one |
| `GET` | `/health` | Service + database health check |

---

## Database

The original desktop tables are unchanged:

`signup`, `signuptwo`, `signupthree`, `login`, `bank`

The web app adds these tables automatically on startup (all `create table if not exists`):

| Table | Purpose |
| --- | --- |
| `transfers` | Transfer audit trail and unique transaction IDs |
| `otp_verifications` | Hashed 5-minute OTP codes for Deposit/Withdraw |
| `transaction_meta` | Notes, categories, and references for legacy ledger entries |
| `beneficiaries` | Saved payees per card |
| `scheduled_transfers` | Future-dated transfers and execution state |
| `bill_payments` | Bill-payment history with references |
| `account_cards` | Freeze state, spending limits, and channel controls |
| `notifications` | In-app notification feed |
| `login_events` | Sign-in history for the security page |
| `profile_overrides` | Editable web contact details for legacy/demo accounts |
| `user_preferences` | Theme, alert, and low-balance settings |
| `support_tickets` | Customer support requests |

Indexes are created for ledger lookups, transfers, notifications, scheduled work, and support tickets.

Deposit and withdrawal payment details are stored on the legacy `bank` ledger in `payment_method`, `mobile_number`, and `transaction_id`. The server adds these columns idempotently on startup, and a unique constraint prevents two transactions from reusing the same Transaction ID. Existing rows stay untouched with `NULL` payment details. This records payment information only — it does not contact a bKash, Nagad, or Rocket gateway.

---

## Security model

- Every debit and transfer runs inside a PostgreSQL transaction.
- Deposits and withdrawals require a 5-minute e-mail OTP; only its SHA-256 hash is stored, and it is verified and consumed inside the same transaction as the money movement, so a failed transaction never burns the code.
- Transfer rows are locked in a stable order, preventing deadlocks and double-spend races between two accounts.
- Balance and daily/monthly card limits are checked **inside** the same transaction.
- Freezing a card immediately blocks withdrawals, transfers, and bill payments.
- Scheduled transfers use `FOR UPDATE SKIP LOCKED` plus savepoints, so one failure cannot block or duplicate other transfers.
- The JWT carries a keyed credential fingerprint — never the PIN — and every request recomputes it from the PIN currently in the database. A PIN change invalidates older tokens without exposing the secret.
- API responses are sent with `Cache-Control: no-store`.

### Production hardening checklist

This repository is deployable and follows common production patterns, but before handling real customer money you should also:

1. **Stop storing legacy PINs in plain text.** The original desktop schema keys the ledger by PIN, so this build preserves compatibility. A real migration should add a hashed credential column (bcrypt/argon2) and update the desktop client.
2. **Use HTTPS** and set `CORS_ORIGIN` to your real frontend origin.
3. Replace the JWT-in-localStorage flow with **httpOnly, Secure, SameSite cookies** and add server-side refresh-token rotation.
4. Add **2FA / step-up authentication** for high-value transfers.
5. Add structured audit logging and a real notification/email provider.
6. Run the database with automated backups, least-privilege roles, and suitable connection pooling.
7. Add Supertest/Playwright integration tests to CI.

---

## Deployment

The repository deploys as **two independent Vercel projects** sharing one PostgreSQL database.

| Project | Root Directory | Framework | Purpose |
| --- | --- | --- | --- |
| Client | `frontend` | Vite | Static React app + SPA routing |
| API | `backend` | Express (auto-detected) | Express app as one Vercel Function |

### 1. Prepare the database

Create a free Neon project and copy the **pooled** connection string (the host containing `-pooler`). No manual migration is needed — `schema.js` creates every web table, index, and column on the first API request.

### 2. Deploy the API first

1. Import the repository at <https://vercel.com/new>.
2. Set **Root Directory** to `backend`.
3. Leave **Framework Preset** on *Auto* (Express is detected).
4. Add environment variables: `DATABASE_URL`, `JWT_SECRET`, `PG_POOL_MAX=3`, `SMTP_USER`, `SMTP_APP_PASSWORD`, `CRON_SECRET`, and later `CORS_ORIGIN`.
5. Deploy and verify:

   ```bash
   curl https://<your-api>.vercel.app/api/health
   # {"ok":true,"uptime":...,"time":"..."}
   ```

### 3. Deploy the client

1. Import the **same** repository again.
2. Set **Root Directory** to `frontend`.
3. Framework: Vite (auto-detected). Build `npm run build`, output `dist`.
4. Add `VITE_API_URL=https://<your-api>.vercel.app/api` for **Production and Preview**. Vite inlines this at build time, so redeploy after changing it.
5. Deploy, then set `CORS_ORIGIN` on the API project to the client URL and redeploy the API.

### 4. Scheduled transfers

Serverless functions cannot keep `setInterval` alive, so the worker runs via a Cron job:

- `backend/vercel.json` calls `GET /api/cron/scheduled-transfers` once a day (`0 0 * * *`) — the maximum frequency on the Hobby plan.
- On Pro, change it to `*/5 * * * *`. On Hobby you can also use a free external cron service to call the endpoint every 5 minutes with `Authorization: Bearer <CRON_SECRET>`.
- Locally, `npm run dev:server` still runs the in-process worker every 30 seconds.

### Vercel caveats

- Static hosting of `frontend/dist` inside Express is ignored on Vercel; the API project only serves `/api/*`.
- Cold starts re-run the schema bootstrap. It is idempotent and cached per instance.
- Rate limiting is in-memory and therefore per instance.
- `.env` files are never uploaded; all secrets come from the Vercel dashboard.
- Node is pinned to 22.x in both `package.json` files.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Request failed (404)` on signup | Only the frontend is running. Use `npm run dev` or `npm start` after `npm run build`. |
| `Cannot reach the server` locally | Start the API with `npm run dev` (or `npm run dev:server`) and check port `5000`. |
| `Cannot reach the server` on Vercel | `VITE_API_URL` must be the **API deployment URL ending in `/api`**, not a `vercel.com` dashboard link. Set it for Production and Preview, then redeploy. |
| `DATABASE_URL is missing` | Copy `backend/.env.example` to `backend/.env` and set the connection string. |
| `JWT_SECRET is missing` | Add a long random `JWT_SECRET` to `backend/.env`. |
| Port 5000 in use | Change `PORT` in `backend/.env` and the proxy target in `frontend/vite.config.js`. |
| Database connection failed | Check `DATABASE_URL`, network access, and SSL settings. |
| Scheduled transfer failed | Check the balance and card limits at the scheduled time; the reason is shown in **Scheduled → History** and in notifications. |
| Old session stopped working | PIN changes invalidate existing tokens by design. Sign in again. |

---

## License

Private banking demonstration project. Add your preferred license before public distribution.
