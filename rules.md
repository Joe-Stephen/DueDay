# RULES.md: Due Day

Read this file and `architecture.md` before making any change. These rules apply to every task.

## 1. Project summary

Due Day is a public Android app (Play Store) for users in India to track all their loans and EMIs in one place, plus income and expenses. It supports many users, so correctness, privacy and security matter.

**Branding:** Always use **Due Day** (`due-day` / `@due-day/*` for packages) as the application name in all UI copy, emails, legal pages, configuration, docs, and future features (while keeping financial domain terms like EMI and EMI schedule accurate).

**Stack:** React Native (Expo, TypeScript), Node.js + TypeScript (Fastify), PostgreSQL, Prisma, Zod, pnpm monorepo.

## 2. Scope

### In scope (v1)
- Auth (email OTP, Google Sign-In)
- Loan CRUD, auto-generated EMI schedule, mark paid / undo
- Dashboard, reminders (push), income and expenses, reports, CSV export
- Account deletion and data export

### Out of scope (do NOT build unless explicitly asked)
- CIBIL / credit score checking
- Auto-detecting EMIs or spends from SMS, bank data, or Account Aggregator
- Payments, money movement, or anything that connects to a user's bank
- iOS-specific work

If a request seems to need something out of scope, stop and ask.

## 3. Working style

- Do only what the current task asks. No extra features, no refactors of unrelated code.
- If requirements are unclear or two reasonable designs exist, ask before building.
- Work in small steps. After each step: typecheck, lint, run tests, and summarize what changed.
- Never leave failing tests, `TODO` without an issue note, or commented-out code.
- Do not add a dependency without saying why. Prefer well-maintained, widely used packages.
- Never edit generated files (Prisma client, lockfiles) by hand.

## 4. Language and code style

- TypeScript `strict: true` everywhere. **No `any`**, no `@ts-ignore` (use `@ts-expect-error` with a reason if unavoidable).
- Small, pure, typed functions. Business logic lives in services or `packages/shared`, never inside route handlers or UI components.
- Name things clearly. No abbreviations except common ones (id, url, emi).
- Use `async/await`. Handle every error path; never swallow errors silently.
- Use ESLint and Prettier as configured. Do not disable rules without a comment explaining why.

## 5. Money rules (critical)

- Store and compute all money as **integer paise** (`number` safe integers or `bigint`). **Never use floats for money.**
- Convert to rupees only at the display layer, using one shared formatting helper (`formatInr`).
- Interest rates are stored as **basis points** (`interestRateBps`: 9.00% = 900).
- All loan math lives in `packages/shared/src/loan-math` and must be pure and fully unit-tested.
- Rounding: round to the nearest paise at each installment; the final installment absorbs the remainder so the closing balance is exactly 0.

## 6. Date and time rules

- Due dates are stored as `DATE` (no time). Timestamps are stored as UTC.
- Each user has an IANA timezone (default `Asia/Kolkata`). Anything "due today" or "reminder at 9am" is evaluated in the user's timezone.
- If `dueDay` does not exist in a month (e.g. 31 in April, 30 in February), use the last day of that month.
- Use one date library (`date-fns` / `date-fns-tz`) consistently. Never do date math with raw millisecond arithmetic.

## 7. Security and privacy rules (critical)

- **Every database query must be scoped to the authenticated user.** Derive `userId` from the verified token only. Never accept a `userId` from the request body, query, or params.
- Return **404** (not 403) when a resource belongs to another user.
- Validate every input (body, query, params) with Zod schemas from `packages/shared`. Reject unknown fields.
- Hash OTPs and refresh tokens before storing. Never store plaintext secrets.
- Never log OTPs, tokens, passwords, emails together with financial amounts, or full request bodies.
- Do not store full bank account or card numbers. If a reference is needed, store only the last 4 digits.
- Secrets come from environment variables only. Never commit `.env`. Keep `.env.example` up to date.
- Apply rate limiting on auth endpoints and on any endpoint that sends email or push.
- Use parameterized queries (Prisma). No raw SQL string concatenation.
- User data deletion must remove all of the user's rows (cascade), and must work.

## 8. API conventions

- REST, JSON, versioned under `/v1`.
- Response shape for errors: `{ "error": { "code": "STRING_CODE", "message": "Human readable" } }`.
- Use proper status codes: 200/201/204, 400 (validation), 401 (unauthenticated), 404, 409 (conflict), 429, 500.
- Pagination on any list that can grow (expenses, payments): cursor-based, default limit 50, max 100.
- Multi-step writes (e.g. create loan + schedule, record payment + update installment) run in a **single DB transaction**.
- Handlers should be thin: parse and validate, call a service, return the result.

## 9. Database rules

- All schema changes go through Prisma migrations. Never edit the database by hand.
- Add indexes for every foreign key and every column used in frequent filters.
- Prefer soft state (`status`, `deletedAt`) for loans and users; hard delete only for account deletion.
- Never write a migration that loses data without calling it out explicitly.

## 10. Mobile (React Native / Expo) rules

- Expo Router for navigation. TanStack Query for server state. Keep local state minimal.
- All API calls go through the single typed API client. No `fetch` calls scattered in components.
- Store tokens only in `expo-secure-store`. Never in AsyncStorage.
- Every screen must handle **loading, empty, and error** states.
- Forms use `react-hook-form` with the shared Zod schemas.
- Support light and dark themes, and large font sizes. Use shared theme tokens, no hard-coded colors.
- Do not request permissions (notifications) on first launch. Ask at a meaningful moment with an explanation.
- Keep components small. Extract reusable ones into `components/`.

## 11. Testing rules

- Unit tests (Vitest) are **required** for all business logic: loan math, schedule generation, reminder selection, dashboard aggregates.
- Integration tests are required for every API endpoint, including at least one test proving a user cannot access another user's data.
- Write tests for edge cases: 0% interest, tenure of 1 month, month-end due dates, leap years, timezone boundaries, duplicate notifications.
- Tests must be deterministic. Inject the current time; never depend on the real clock.
- A task is not done until tests pass.

## 12. Git and commits

- One logical change per commit. Conventional commit messages (`feat:`, `fix:`, `test:`, `chore:`, `docs:`).
- Do not commit secrets, build output, or `node_modules`.

## 13. Definition of done

A task is done only when all of these are true:
1. It does what was asked, and nothing extra.
2. `pnpm typecheck`, `pnpm lint` and `pnpm test` all pass.
3. New logic has tests, including edge cases.
4. Security rules above are respected (user scoping, validation, no sensitive logging).
5. Docs are updated if behavior or structure changed (`architecture.md`, `.env.example`).
6. A short summary is given: what changed, what was tested, anything needing my review.

## 14. When to stop and ask

Stop and ask me before:
- Adding a new dependency, service, or table not in `architecture.md`
- Changing money, date, auth, or notification logic
- Anything touching out-of-scope features
- Deleting data or writing a destructive migration
