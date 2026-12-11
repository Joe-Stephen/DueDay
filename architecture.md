# ARCHITECTURE.md: Due Day

Keep this file up to date whenever structure, schema, or flows change. See `rules.md` for the coding rules.

## 1. Overview

A public Android app where users track all their loans and EMIs in one place, plus income and expenses.

```
┌────────────────────┐        HTTPS / JSON         ┌─────────────────────┐
│  Mobile app        │ ──────────────────────────► │  API (Fastify, TS)  │
│  React Native      │ ◄────────────────────────── │  /v1/*              │
│  (Expo)            │                             └─────────┬───────────┘
└─────────▲──────────┘                                       │ Prisma
          │ push                                             ▼
          │                                         ┌─────────────────────┐
┌─────────┴──────────┐   scheduled job (hourly)     │  PostgreSQL         │
│  FCM / Expo Push   │ ◄─────────────────────────── │                     │
└────────────────────┘      (inside the API)        └─────────────────────┘
```

- One backend service (a modular monolith). No microservices.
- One Postgres database. No Redis or queue in v1; add one only if the scheduled job outgrows a simple cron.
- Shared TypeScript package used by both API and mobile app for types, Zod schemas, and loan math.

## 2. Repository layout

```
/
├── rules.md
├── architecture.md
├── package.json              # pnpm workspace root
├── pnpm-workspace.yaml
├── Dockerfile                # Production multi-stage API image
├── .github/workflows/ci.yml  # PR/main CI (typecheck, lint, test)
├── docs/
│   └── play-store-release.md # Data Safety form & Play Console release checklist
├── apps/
│   ├── api/
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   ├── migrations/
│   │   │   └── seed.ts
│   │   └── src/
│   │       ├── app.ts               # Fastify app factory
│   │       ├── server.ts            # Fastify bootstrap
│   │       ├── config/              # env parsing (Zod)
│   │       ├── plugins/             # auth, rate-limit, error handler, helmet, cors
│   │       ├── modules/
│   │       │   ├── auth/            # routes, service, otp, tokens, google, /me
│   │       │   ├── loans/           # routes, service, schedule
│   │       │   ├── payments/        # undo payment route
│   │       │   ├── dashboard/       # dashboard aggregates & overdue marking
│   │       │   ├── income/
│   │       │   ├── expenses/        # categories & expenses
│   │       │   ├── reports/         # cashflow, spending, interest, payoff, csv
│   │       │   ├── notifications/   # device tokens, reminder job, push sender
│   │       │   ├── health/          # /health and /v1/health
│   │       │   └── account/         # export, deletion, public HTML pages
│   │       ├── lib/                 # prisma client, money, dates, clock, mailer, sentry
│   │       └── jobs/                # cron registrations
│   └── mobile/
│       ├── eas.json                 # EAS Build profiles (development/staging/production)
│       ├── app/                     # Expo Router screens
│       │   ├── (auth)/
│       │   ├── (tabs)/              # dashboard, loans, money, settings
│       │   ├── loans/               # form, [id] detail
│       │   ├── reports.tsx
│       │   └── legal.tsx
│       ├── components/
│       ├── api/                     # typed API client, auth context, TanStack Query hooks
│       ├── theme/                   # ThemeProvider, useTheme, tokens, theme resolution
│       └── lib/                     # secure storage, formatters, notifications, sentry, export
└── packages/
    └── shared/
        └── src/
            ├── schemas/             # Zod schemas (request/response)
            ├── types/
            └── loan-math/           # calculateEmi, generateSchedule, tests
```

Each API module follows the same pattern: `routes.ts` (thin, validates and calls the service), `service.ts` (business logic), and tests alongside.

## 3. Tech choices

| Area | Choice | Reason |
|---|---|---|
| Mobile | React Native + Expo (EAS Build) | One codebase, simple Play Store builds |
| Navigation | Expo Router | File-based, standard with Expo |
| Server state | TanStack Query | Caching, refetch, optimistic updates |
| Forms | react-hook-form + Zod | Shared validation with the backend |
| API | Fastify + TypeScript | Fast, schema-friendly, good plugin model |
| Validation | Zod (in `packages/shared`) | One source of truth for types |
| ORM | Prisma | Typed queries, easy migrations |
| Database | PostgreSQL | Relational data, transactions, aggregates |
| Push | FCM via Expo notifications | Simple Android push |
| Scheduling | node-cron inside the API | Enough for v1 |
| Errors | Sentry (mobile + API) | Crash and error visibility |
| Tests | Vitest | Fast, TS-native |

## 4. Data model

All money columns are integer **paise**. Interest rates are **basis points**. All tables have `createdAt` / `updatedAt`.

### User
`id`, `email` (unique), `name`, `timezone` (default `Asia/Kolkata`), `reminderDaysBefore` (int[], default `[3]`), `reminderHour` (int, default 9), `deletedAt`

### Loan
`id`, `userId` → User, `provider`, `loanType` (HOME, PERSONAL, VEHICLE, EDUCATION, CREDIT_CARD, BNPL, OTHER), `principalPaise`, `interestRateBps`, `tenureMonths`, `emiPaise`, `startDate`, `dueDay` (1–31), `autopayEnabled`, `status` (ACTIVE, CLOSED), `notes`

### EmiSchedule
`id`, `loanId` → Loan, `installmentNo`, `dueDate` (DATE), `amountPaise`, `interestPaise`, `principalPaise`, `closingBalancePaise`, `status` (PENDING, PAID, OVERDUE), `paidAt`
Unique: `(loanId, installmentNo)`. Index: `(loanId, dueDate)`, `(status, dueDate)`.

### Payment
`id`, `loanId` → Loan, `scheduleId` → EmiSchedule (nullable), `amountPaise`, `paidOn` (DATE), `notes`

### IncomeEntry
`id`, `userId` → User, `month` (DATE, first of the month), `amountPaise`, `source`, `notes`
Unique: `(userId, month, source)`.

### Category
`id`, `userId` (nullable = default category), `name`

### Expense
`id`, `userId` → User, `categoryId` → Category, `amountPaise`, `spentOn` (DATE), `notes`
Index: `(userId, spentOn)`.

### DeviceToken
`id`, `userId` → User, `token` (unique), `platform`, `lastSeenAt`

### NotificationLog
`id`, `userId`, `scheduleId` (nullable), `type` (EMI_REMINDER, INCOME_PROMPT), `sentForDate`, `sentAt`
Unique: `(userId, scheduleId, type, sentForDate)` to prevent duplicate sends.

### OtpCode and RefreshToken
`OtpCode`: `id`, `email`, `codeHash`, `expiresAt`, `attempts`, `consumedAt`
`RefreshToken`: `id`, `userId`, `tokenHash`, `expiresAt`, `revokedAt`, `replacedById`

All user-owned tables cascade-delete when the User is deleted.

## 5. Key flows

### 5.1 Auth
1. Client calls `request-otp` with an email. API stores a hashed 6-digit OTP (10 min expiry), rate limited, and emails it.
2. Client calls `verify-otp`. API checks the hash, expiry and attempts, creates the user if new, and returns a 15-minute access JWT plus a rotating refresh token.
3. Google Sign-In: client sends the Google ID token to `/v1/auth/google`. API verifies it and issues the same token pair.
4. On a 401, the client calls `refresh`. Each refresh rotates the token; reuse of a revoked token revokes the whole token family.
5. Mobile stores tokens only in `expo-secure-store`.

### 5.2 Create loan and schedule
1. Client submits the loan (provider, principal, rate, tenure, start date, due day, autopay). EMI is auto-calculated and can be overridden.
2. API validates with Zod, then in one transaction: inserts the Loan, calls `generateSchedule()` from `packages/shared`, and bulk inserts the EmiSchedule rows.
3. Editing amount, rate, tenure or due day regenerates only future `PENDING` installments. Paid history is never rewritten.

### 5.3 Mark EMI paid / undo
1. `POST /v1/loans/:id/payments` in one transaction: insert Payment, set the matching EmiSchedule to `PAID` with `paidAt`.
2. Undo reverses both in one transaction.
3. A loan becomes `CLOSED` when all installments are `PAID`.

### 5.4 Overdue marking
A job (daily, and also run before the dashboard query) sets `PENDING` installments with `dueDate` before today (in the user's timezone) to `OVERDUE`.

### 5.5 Reminders
1. Mobile registers a device token after the user grants notification permission, with a short explanation first.
2. Hourly job: find users whose current local hour equals `reminderHour`, then find their unpaid installments due in `reminderDaysBefore` days (or today).
3. Skip any already in `NotificationLog`. Send the push, then write the log row.
4. On FCM "invalid token" errors, delete that DeviceToken.
5. On the 1st of each month at the user's reminder hour, send the "What did you earn this month?" prompt if no income exists for that month.

### 5.6 Dashboard
`GET /v1/dashboard` returns: total monthly EMI outgo, total outstanding principal, active loan count, dues in the next 7 and 30 days, overdue installments, and the EMI-to-income ratio for the current month. All values come from SQL aggregates scoped to the user.

### 5.7 Reports
`GET /v1/reports/*`: monthly cashflow (income − expenses − EMIs), spending by category, interest vs principal paid per loan, payoff timeline and debt-free date, 12-month EMI-to-income trend, plus CSV export.

### 5.8 Account deletion and export
- `DELETE /v1/account` removes the user and cascades to all their data, and revokes all tokens.
- `GET /v1/account/export` returns all of the user's data as JSON.
- A public web page explains how to request deletion (required by Google Play).

## 6. API surface (v1)

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/request-otp`, `/auth/verify-otp`, `/auth/google`, `/auth/refresh`, `/auth/logout`, `GET /me`, `PATCH /me` |
| Loans | `GET/POST /loans`, `GET/PATCH/DELETE /loans/:id`, `GET /loans/:id/schedule` |
| Payments | `POST /loans/:id/payments`, `DELETE /payments/:id` |
| Dashboard | `GET /dashboard` |
| Income | `GET/POST /income`, `PATCH/DELETE /income/:id` |
| Expenses | `GET/POST /expenses`, `PATCH/DELETE /expenses/:id`, `GET/POST /categories` |
| Reports | `GET /reports/cashflow`, `/reports/spending`, `/reports/interest`, `/reports/payoff`, `/reports/export.csv` |
| Devices | `POST /devices`, `DELETE /devices/:token` |
| Account | `GET /account/export`, `DELETE /account`, plus public `GET /account-deletion` & `GET /privacy-policy` |
| Health | `GET /health`, `GET /v1/health` |

Conventions are in `rules.md` section 8.

## 7. Mobile structure

Tabs:
- **Dashboard:** summary cards, upcoming dues, overdue banner, due-date calendar
- **Loans:** grouped list, add/edit form, detail with schedule and mark paid
- **Money:** monthly income entry, quick-add expense, month filter
- **Settings:** appearance (System/Light/Dark), reminders, timezone, export data, delete account, privacy policy and terms

Data flow: screen → TanStack Query hook → typed API client (adds the access token, refreshes on 401) → API.

## 8. Security summary

- JWT access (15 min) and rotating refresh tokens; OTPs and refresh tokens stored hashed
- Every query scoped by the authenticated `userId`; 404 for other users' resources
- Zod validation on all inputs; rate limiting; security headers; CORS allow-list
- No sensitive values in logs; Sentry scrubbing enabled
- HTTPS only; database encrypted at rest by the hosting provider; automated backups
- Minimal data collection, matched to the Play Console Data Safety form

## 9. Environments and deployment

| Env | API | Database | Mobile build |
|---|---|---|---|
| dev | local | local Postgres (Docker) | Expo dev client |
| staging | Cloud Run or Railway | separate managed Postgres | EAS internal build |
| prod | Cloud Run or Railway | managed Postgres with backups | EAS production AAB |

- CI (GitHub Actions) on every PR: install, typecheck, lint, test.
- Migrations run with `prisma migrate deploy` on release.
- Config comes from environment variables, validated at startup. Missing config fails fast.

## 10. Environment variables (API)

`DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `GOOGLE_CLIENT_ID`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_SECURE`, `CORS_ORIGIN`, `EXPO_ACCESS_TOKEN`, `ENABLE_CRON_JOBS`, `SENTRY_DSN`, `NODE_ENV`, `PORT`, `LOG_LEVEL`, `APP_VERSION`. Keep `.env.example` current.

## 11. Future work (not in v1)

- CIBIL / credit score tracking
- Auto-detecting EMIs and spends (SMS, Account Aggregator)
- Prepayment and part-payment modeling, floating-rate loans
- Payoff strategies (avalanche vs snowball)
- iOS release
- Move reminders to a queue (e.g. BullMQ) if volume requires it
