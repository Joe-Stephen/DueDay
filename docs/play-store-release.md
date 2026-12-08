# Play Store Compliance & Release Checklist (Due Day)

## 1. Environments (`dev` / `staging` / `prod`)

| Environment | API                                     | Database                                             | Mobile Build (`eas.json`)                                 |
| ----------- | --------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------- |
| `dev`       | `pnpm dev:api` (`localhost:3000`)       | Local Postgres `due_day`                             | `eas build --profile development --platform android`      |
| `staging`   | Cloud Run / Railway staging             | Managed Postgres (separate DB + daily backups)       | `eas build --profile staging --platform android`          |
| `prod`      | Cloud Run / Railway prod (`Dockerfile`) | Managed Postgres with automated daily backups + PITR | `eas build --profile production --platform android` (AAB) |

Required API environment variables in `staging` and `prod`:

- `NODE_ENV=production`
- `PORT=3000`
- `DATABASE_URL` (TLS-enabled managed Postgres URL)
- `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` (distinct 32+ char random secrets)
- `CORS_ORIGIN` (comma-separated allowed web origins; empty if native-only)
- `GOOGLE_CLIENT_ID` (OAuth 2.0 Web/Android client ID)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (SMTP credentials for OTP emails)
- `EXPO_ACCESS_TOKEN` (Expo Push API token)
- `SENTRY_DSN` (Sentry API DSN)
- `ENABLE_CRON_JOBS=true`

---

## 2. Google Play Console Data Safety Form Guide

Fill out the **Data Safety** form in Play Console with the following declarations based on what the app actually collects:

1. **Data collection & security:**
   - Does your app collect or share any required user data types? **Yes**
   - Is all user data collected encrypted in transit? **Yes** (HTTPS/TLS enforced in production)
   - Do you provide a way for users to request that their data is deleted? **Yes**
     - In-app deletion: **Settings -> Delete account permanently** (`DELETE /v1/account`)
     - Public web deletion URL: `https://<your-api-domain>/account-deletion`
2. **Data types collected:**
   - **Personal info -> Email address:** Collected (required for OTP / Google Sign-In authentication). Purpose: _Account management_. Not shared for advertising.
   - **Personal info -> Name:** Optional (user-editable profile display name). Purpose: _Account management_.
   - **Financial info -> Other financial info** _(user-entered loans, EMI schedules, payment marks, monthly income, expenses)_: Collected (required when user enters entries). Purpose: _App functionality_. Encrypted in transit and at rest.
   - **App info and performance -> Crash logs** _(only if `EXPO_PUBLIC_SENTRY_DSN` is enabled)_: Collected for _Analytics / Crash diagnostics_ (PII scrubbed via `beforeSend`).
   - **Device or other IDs -> Push notification token** _(only if user grants notification permission)_: Collected for _App functionality (EMI due reminders)_.
3. **Explicitly NOT collected:**
   - SMS / Call logs (no SMS auto-read)
   - Contacts, Location, Camera, Microphone, Photos, Credit bureau / CIBIL scores, Bank account numbers.

---

## 3. Step-by-Step Play Console Release Checklist

### A. Pre-launch Setup

1. Host the API via the root `Dockerfile` on **Cloud Run** or **Railway** with a managed PostgreSQL database (enable automated daily backups + test restore before launch).
2. Verify public HTTPS endpoints resolve cleanly:
   - `GET https://<api-domain>/health` -> `200 OK`
   - `GET https://<api-domain>/privacy-policy` -> `200 OK`
   - `GET https://<api-domain>/account-deletion` -> `200 OK`
3. Update `apps/mobile/eas.json` (`production.env.EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_GOOGLE_CLIENT_ID`, `EXPO_PUBLIC_SENTRY_DSN`) and run `eas init` inside `apps/mobile` to link your EAS `projectId`.
4. Build the production Android App Bundle:
   ```bash
   cd apps/mobile
   eas build --platform android --profile production
   ```

### B. Internal Testing

1. Create the app in **Google Play Console** -> **Testing -> Internal testing**.
2. Upload the `.aab` built by EAS (or submit via `eas submit --platform android --profile production`).
3. Add internal tester emails and share the opt-in link.
4. Test end-to-end on physical Android hardware:
   - Email OTP login + Google Sign-In
   - Create/edit loan, mark EMI paid, undo payment
   - Notification permission prompt & push delivery
   - Income/expense entry, reports charts, CSV export, JSON export, account deletion

### C. Closed Testing (Required for Personal Developer Accounts)

1. Check Google Play Console's current **Closed Testing** policy for new personal developer accounts (typically requires a minimum number of opted-in testers continuously for 14 days before Production access unlocks).
2. Promote the verified build from Internal -> **Closed testing** track, add your testers, and monitor crash-free rate in **Android Vitals** + **Sentry**.
3. Complete **App Content** declarations (Privacy Policy URL `https://<api-domain>/privacy-policy`, Data Safety form, Target Audience, Ads = No, Financial Features declaration noting this is a manual personal EMI/expense tracker with no lending, payments, or credit checks).

### D. Production Rollout

1. Apply for / unlock **Production** access once closed testing passes.
2. Promote the tested release to **Production** using a staged rollout (e.g., `20%` -> `50%` -> `100%`) while monitoring API logs, Sentry errors, and Play Console Android Vitals.
