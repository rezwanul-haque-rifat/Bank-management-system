# FRL Bank — Digital Banking Web App

A full-stack, responsive digital banking experience built with **React + Vite**,
**Express** and **PostgreSQL (Neon)**. It keeps the original desktop/ATM business
logic and legacy tables working while adding the features people expect from a
modern banking product.

![Stack](https://img.shields.io/badge/React-18-61dafb)
![Stack](https://img.shields.io/badge/Express-4-000000)
![Stack](https://img.shields.io/badge/PostgreSQL-Neon-336791)
![UI](https://img.shields.io/badge/UI-dark%20%2F%20light-34d399)

---

## What is included

### Banking
- 3-step account application (`signup` → `signuptwo` → `signupthree`)
- Card number + PIN sign-in with server-side session validation
- Deposit, cash withdrawal, fast cash and instant FRL-to-FRL transfers
- 2-step e-mail OTP verification for deposits and withdrawals (Gmail SMTP)
- Full statement with search, type filters, date range, sorting, pagination and CSV export
- Printable transaction receipts with reference numbers
- 4-digit PIN change that immediately invalidates older sessions

### Real-world features
- **Beneficiaries** — save, edit and remove trusted payees
- **Scheduled transfers** — future-dated transfers executed by a background worker
- **Bill payments** — utilities, mobile top-up, TV, education, insurance and more
- **Card controls** — freeze/unfreeze, daily and monthly limits, contactless/online toggles
- **In-app notifications** — transfer, deposit, bill, card and scheduled-transfer alerts
- **Low-balance alerts** — warn you when your balance drops below your chosen threshold
- **Analytics** — cash-flow charts, spending categories, daily activity, top counterparties
- **Profile & security centre** — contact details, sign-in history, notification preferences
- **Support centre** — FAQs and support ticket history

### UX / engineering
- Responsive sidebar + mobile bottom navigation
- Dark and light themes with persistence
- Loading skeletons, empty states, toasts and accessible modals
- Route-level code splitting (charts are only downloaded when needed)
- Helmet security headers, rate limiting, `no-store` API caching policy
- Parameterised SQL, transactional money movement, row locking and savepoints
- Additive database migrations that leave the desktop schema untouched

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, React Router 7, Vite 6, Recharts, Lucide icons, hand-written CSS design system |
| Backend | Node.js 22, Express 4, JWT, Helmet, express-rate-limit |
| Database | PostgreSQL (tested on Neon), `pg` connection pool |
| Tooling | npm, Vite build, Node's built-in test runner |

---

## Requirements

- Node.js **22+**
- A PostgreSQL 14+ database (Neon works out of the box)
- Internet access for the cloud database

---

## Install & run

```bash
cd C:\Rifat\BankManagement\web
npm run install:all
```

`install:all` installs the two independent packages: `frontend/` (React + Vite)
and `backend/` (Express API). The root `package.json` is only an orchestrator and
has no dependencies of its own.

### Development (frontend + backend together)

```bash
npm run dev
```

| Service | URL |
| --- | --- |
| Frontend | http://localhost:5173 |
| API | http://localhost:5000/api |

`npm run dev` starts both processes. Vite proxies `/api` to Express, so opening
the frontend through Vite is required during development. You can also run them
separately with `npm run dev:client` and `npm run dev:server` in two terminals.

### Production build

```bash
npm run build
npm start
```

- App and API: **http://localhost:5000** (Express serves `frontend/dist` and the API)

### Tests

```bash
npm test
```

Unit tests use Node's built-in test runner (`backend/tests` for validation, IDs
and money helpers; `frontend/tests` for formatting utilities). A production team
should add Supertest API tests and Playwright browser tests to CI as described in
the hardening checklist.

### Demo account

- **Card:** `1409962997389380`
- **PIN:** `6`

The login page also has a **Try the demo account** shortcut that fills the form.

> New accounts receive a generated 16-digit card number and a unique 4-digit PIN.

---

## Configuration

The two packages read their own environment files:

| File | Used by | Committed |
| --- | --- | --- |
| `backend/.env` | Express API | no (ignored) |
| `frontend/.env` | Vite build/dev | no (ignored) |

Start from the examples:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

`backend/.env`:

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require
JWT_SECRET=replace-with-a-long-random-string
PORT=5000
PG_POOL_MAX=10
CORS_ORIGIN=
CRON_SECRET=replace-with-a-long-random-string
SMTP_USER=your-address@gmail.com
SMTP_APP_PASSWORD=your-16-character-app-password
```

- `DATABASE_URL` — **required**. `channel_binding` is stripped automatically because
  `node-postgres` does not understand it; SSL remains enabled.
- `JWT_SECRET` — **required**. Set it to a long random value. Changing it signs out
  every existing session.
- `SMTP_USER` / `SMTP_APP_PASSWORD` — Gmail address and Google App Password used
  to send Deposit/Withdraw OTP codes. Locally, if they are missing or delivery
  fails, the code is printed to the console as `[DEV EMAIL] OTP for ...` and
  returned as `devOtp` so testing is never blocked. On Vercel
  (`VERCEL` / `NODE_ENV=production`) both fallbacks are disabled: the API returns
  `502` instead and the code is never logged or echoed, so an account must have a
  registered e-mail address before it can move money.
- `PG_POOL_MAX` — optional connection-pool size (default `10`). Use `3` (or the
  Neon pooler limit) when deploying the API to a serverless host.
- `CORS_ORIGIN` — optional comma-separated allow-list. Leave empty when the app is
  served by the same Express server; on Vercel set it to the client URL.
- `CRON_SECRET` — protects `GET /api/cron/scheduled-transfers`. Required on
  Vercel; the Cron job sends it as `Authorization: Bearer <CRON_SECRET>`.

To point the frontend at a different API host, set it in `frontend/.env`:

```dotenv
VITE_API_URL=https://your-api.example.com/api
```

Leave `VITE_API_URL` unset for local development (Vite proxies `/api` to
`http://127.0.0.1:5000`) and for single-server hosting (same origin).

---

## Database

The original desktop tables are unchanged:

`signup`, `signuptwo`, `signupthree`, `login`, `bank`

The web app adds these tables automatically on startup (all `create table if not exists`):

| Table | Purpose |
| --- | --- |
| `transfers` | Transfer audit trail and unique transaction IDs |
| `otp_verifications` | Hashed 5-minute OTP codes for Deposit/Withdraw |
| `transaction_meta` | Notes, categories and references for legacy ledger entries |
| `beneficiaries` | Saved payees per card |
| `scheduled_transfers` | Future-dated transfers and execution state |
| `bill_payments` | Bill-payment history with references |
| `account_cards` | Freeze state, spending limits and channel controls |
| `notifications` | In-app notification feed |
| `login_events` | Sign-in history for the security page |
| `profile_overrides` | Editable web contact details for legacy/demo accounts |
| `user_preferences` | Theme, alert and low-balance settings |
| `support_tickets` | Customer support requests |

Indexes are created for ledger lookups, transfers, notifications, scheduled work
and support tickets.

Deposit and withdrawal payment details are stored on the legacy `bank` ledger in
`payment_method`, `mobile_number` and `transaction_id`. The web server adds these
columns idempotently on startup, and a unique database constraint prevents two
transactions from reusing the same Transaction ID. Existing rows are untouched
and keep `NULL` payment details. This records payment information only — it does
not contact a bKash, Nagad or Rocket gateway.

---

## API overview

All routes are prefixed with `/api`. Protected routes require
`Authorization: Bearer <token>`.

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
| `POST` | `/deposit` | Deposit money with payment method, mobile number, e-mail OTP and wallet PIN |
| `POST` | `/withdraw` | Withdraw cash (max TK 20,000) with payment method, mobile number and e-mail OTP |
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

## Project structure

```
web/
├─ backend/                 # Express API (deployed as its own Vercel project)
│  ├─ app.js                # Express app, security, static hosting, errors
│  ├─ index.js              # Server entry: listen + background worker
│  ├─ init.js               # Lazy, cached DB/schema bootstrap
│  ├─ db.js                 # PostgreSQL pool from DATABASE_URL
│  ├─ env.js                # Loads backend/.env
│  ├─ auth.js               # JWT signing + session validation
│  ├─ helpers.js            # Validation, amounts, IDs, dates
│  ├─ ledger.js             # Balance, debits, transfers, limits, reads
│  ├─ mailer.js             # Gmail SMTP OTP delivery + dev fallback
│  ├─ notify.js             # Notification helper
│  ├─ schema.js             # Additive migrations
│  ├─ scheduler.js          # Scheduled-transfer worker
│  ├─ package.json          # API dependencies + scripts
│  ├─ vercel.json           # Cron config for the API project
│  ├─ tests/                # API unit tests (validation, IDs, money)
│  └─ routes/
│     ├─ auth.routes.js
│     ├─ account.routes.js
│     ├─ banking.routes.js
│     ├─ transactions.routes.js
│     ├─ features.routes.js
│     └─ cron.routes.js
├─ frontend/                # React client (deployed as its own Vercel project)
│  ├─ src/
│  │  ├─ pages/             # Login, Signup, Dashboard, Transactions, ...
│  │  ├─ components/        # AppShell, UI primitives, toasts, charts
│  │  ├─ api.js             # Fetch client + CSV download
│  │  ├─ auth.jsx           # Auth context
│  │  ├─ theme.jsx          # Dark/light theme
│  │  └─ styles.css         # Design system + responsive rules
│  ├─ public/icon/          # Brand assets
│  ├─ tests/                # Client unit tests (formatting utilities)
│  ├─ index.html
│  ├─ vite.config.js        # Dev server + /api proxy to the backend
│  ├─ package.json          # Client dependencies + scripts
│  └─ vercel.json           # Client (Vite/SPA) config
├─ scripts/dev.mjs          # Runs backend + frontend together
├─ package.json             # Orchestrator scripts (no dependencies)
└─ README.md
```

`frontend/` and `backend/` are fully independent packages: each has its own
`package.json`, lockfile, `node_modules` and `.env`. The root package only wires
them together:

| Command | Effect |
| --- | --- |
| `npm run install:all` | Install both packages |
| `npm run dev` | Run API + Vite dev server together |
| `npm run dev:server` | API only (`backend`, port 5000) |
| `npm run dev:client` | Vite only (port 5173) |
| `npm run build` | Build the client into `frontend/dist` |
| `npm start` | Serve the built client + API from Express |
| `npm test` | Run both test suites |

---

## Deploying to Vercel

The repository is ready to be deployed as **two independent Vercel projects**
that share one PostgreSQL database:

| Project | Root Directory | Framework | Purpose |
| --- | --- | --- | --- |
| Client | `frontend` | Vite | Static React app + SPA routing |
| API | `backend` | Express (auto-detected) | Express app as one Vercel Function |

The two configs live in different folders, so the projects never interfere:

- `frontend/vercel.json` → client build + SPA fallback to `index.html`
- `backend/vercel.json` → scheduled-transfer Cron job

### 1. Prepare the database (Neon)

1. Create a free Neon project and copy the **pooled** connection string
   (the one with `-pooler` in the host).
2. Nothing else to run: `schema.js` creates every web table, index and column on
   the first API request of each instance.

### 2. Deploy the API first (you need its URL for the client)

1. Push this repository to GitHub (already done).
2. Go to <https://vercel.com/new> → import the repository.
3. Set **Root Directory** to `backend`.
4. Leave **Framework Preset** on *Auto* — Vercel detects Express. If asked,
   choose **Express**. Build command and output directory stay empty.
5. Add these **Environment Variables** (Production + Preview):

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | Neon pooled connection string |
   | `JWT_SECRET` | long random string (`openssl rand -hex 32`) |
   | `PG_POOL_MAX` | `3` (each serverless instance opens its own pool) |
   | `SMTP_USER` | Gmail address for OTP mail |
   | `SMTP_APP_PASSWORD` | Google App Password (16 characters) |
   | `CRON_SECRET` | long random string |
   | `CORS_ORIGIN` | `https://<your-client>.vercel.app` (add after step 3) |

6. Deploy, then verify:

   ```bash
   curl https://<your-api>.vercel.app/api/health
   # {"ok":true,"uptime":...,"time":"..."}
   ```

The API is served from the project root (no `/api` prefix on the host), and
every route already lives under `/api`, e.g.
`https://<your-api>.vercel.app/api/auth/login`.

### 3. Deploy the client

1. <https://vercel.com/new> → import the **same** repository again.
2. **Root Directory**: `frontend`.
3. **Framework Preset**: Vite (auto-detected). Build `npm run build`,
   output `dist` — both come from `frontend/vercel.json`.
4. Add one environment variable:

   | Variable | Value |
   | --- | --- |
   | `VITE_API_URL` | `https://<your-api>.vercel.app/api` |

   Use the API **deployment** address, not the Vercel dashboard page
   (`https://vercel.com/<team>/<project>`). Vite inlines this at build time, so
   set it **before** the first build and redeploy after changing it. Set it for
   both **Production** and **Preview**: preview URLs such as
   `frontend-gamma-five-15.vercel.app` are built with the Preview variables.
5. Deploy, then go back to the **API** project and set `CORS_ORIGIN` to the
   client URL (`https://<your-client>.vercel.app`) and redeploy.

### 4. Scheduled transfers on Vercel

Serverless functions cannot keep `setInterval` alive, so the worker runs
through a Cron job instead:

- `backend/vercel.json` registers `GET /api/cron/scheduled-transfers` once a day
  (`0 0 * * *`), which is the maximum frequency allowed on the Hobby plan.
- On the Pro plan change it to `*/5 * * * *` for a five-minute cadence.
- On Hobby you can also use a free external cron service (for example
  cron-job.org) to call
  `https://<your-api>.vercel.app/api/cron/scheduled-transfers` every 5 minutes
  with the header `Authorization: Bearer <CRON_SECRET>`.

The endpoint returns `401` without the secret and `503` when `CRON_SECRET` is
missing on Vercel. Locally, `npm run dev:server` still runs the in-process
worker every 30 seconds and the endpoint works without a secret.

### 5. Deploying from the CLI (optional)

```bash
# API (from the backend folder, linked to the API project)
cd backend
npx vercel --prod

# Client (from the frontend folder, linked to the client project)
cd ../frontend
npx vercel --prod
```

`npx vercel` links each folder to a different project on first run, so the two
deployments stay separate.

### 6. Vercel caveats worth knowing

- **`frontend/dist` static hosting inside Express is ignored on Vercel.** The
  API project only serves `/api/*`; the client project serves the UI and rewrites
  unknown paths to `index.html`.
- **Cold starts re-run the schema bootstrap.** It is idempotent and cached per
  instance, so this only adds a little latency on the first request.
- **Rate limiting is per instance** (in-memory). It still blocks abusive
  bursts, but the limit is not global.
- **`.env` is never uploaded.** All secrets come from the Vercel dashboard.
- **Node version** is pinned to 22.x in both `package.json` files.

---

## How money movement stays safe

- Every debit and transfer runs inside a PostgreSQL transaction.
- Deposits and withdrawals require a 5-minute e-mail OTP; only its SHA-256 hash is
  stored, and it is verified and consumed inside the same transaction as the money
  movement so a failed transaction never burns the code.
- Transfer rows are locked in a stable order, preventing deadlocks and
  double-spend races between two accounts.
- Balance and daily/monthly card limits are checked **inside** the same transaction.
- Freezing a card immediately blocks withdrawals, transfers and bill payments.
- Scheduled transfers use `FOR UPDATE SKIP LOCKED` plus savepoints so a single
  failure cannot block or duplicate other transfers.
- The JWT carries a keyed credential fingerprint — never the PIN — and every
  request recomputes that fingerprint from the PIN currently in the database.
  A PIN change therefore invalidates older tokens without exposing the secret.
- API responses are sent with `Cache-Control: no-store`.

---

## Production hardening checklist

This repository is deployable and follows common production patterns, but before
handling real customer money you should also:

1. **Stop storing legacy PINs in plain text.** The original desktop schema keys the
   ledger by PIN, so this build preserves compatibility. A real migration should add
   a hashed credential column (e.g. bcrypt/argon2) and update the desktop client.
2. **Use HTTPS** and set `CORS_ORIGIN` to your real frontend origin.
3. Replace the JWT-in-localStorage flow with **httpOnly, Secure, SameSite cookies**
   and add server-side refresh-token rotation.
4. Add **2FA / step-up authentication** for high-value transfers.
5. Add structured audit logging and a real notification/email provider.
6. Run the database with automated backups, least-privilege roles and connection
   pooling appropriate for your provider.
7. Add automated tests (Vitest/Supertest/Playwright) to your CI pipeline.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Request failed (404)` on signup | Only the frontend is running. Use `npm run dev` or `npm start` after `npm run build`. |
| `Cannot reach the server` locally | Start the API with `npm run dev` (or `npm run dev:server`) and check port `5000`. |
| `Cannot reach the server` on Vercel | `VITE_API_URL` is wrong. It must be the **API deployment URL ending in `/api`** (e.g. `https://your-api.vercel.app/api`), not the Vercel dashboard link (`https://vercel.com/<team>/<project>`). Set it for Production **and** Preview, then redeploy the frontend. |
| `DATABASE_URL is missing` | Copy `backend/.env.example` to `backend/.env` and set the connection string. |
| `JWT_SECRET is missing` | Add a long random `JWT_SECRET` to `backend/.env`. |
| Port 5000 in use | Change `PORT` in `backend/.env` and the proxy target in `frontend/vite.config.js`. |
| Database connection failed | Check `DATABASE_URL`, network access and SSL settings. |
| Scheduled transfer failed | Check the balance and card limits at the scheduled time; the reason is shown in **Scheduled → History** and in notifications. |
| Old session stopped working | PIN changes invalidate existing tokens by design. Sign in again. |

---

## License

Private banking demonstration project. Add your preferred license before public
distribution.
