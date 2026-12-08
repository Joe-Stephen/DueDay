import type { FastifyInstance, preHandlerAsyncHookHandler } from "fastify";
import type { AccountService } from "@/modules/account/service.js";

const ACCOUNT_DELETION_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>EMI Tracker - Account Deletion</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; max-width: 720px; margin: 40px auto; padding: 0 20px; line-height: 1.6; color: #111827; }
      h1 { font-size: 1.75rem; }
      .card { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 10px; padding: 16px 20px; margin: 20px 0; }
      code { background: #eef2ff; padding: 2px 6px; border-radius: 4px; }
    </style>
  </head>
  <body>
    <h1>EMI Tracker &mdash; Delete Your Account &amp; Data</h1>
    <p>You can permanently delete your EMI Tracker account and all associated financial data at any time.</p>
    <div class="card">
      <h2>Option 1: Delete inside the Android app (Immediate)</h2>
      <ol>
        <li>Open <strong>EMI Tracker</strong> and sign in to your account.</li>
        <li>Go to the <strong>Settings</strong> tab.</li>
        <li>Tap <strong>Delete Account</strong> and confirm permanent deletion.</li>
      </ol>
    </div>
    <div class="card">
      <h2>Option 2: Request deletion via support</h2>
      <p>If you can no longer access the app, email <strong>support@emitracker.app</strong> from your registered email address with the subject <code>Delete My EMI Tracker Account</code>.</p>
    </div>
    <h2>What gets deleted</h2>
    <p>Deleting your account permanently removes your profile, loans, EMI schedules, payment records, income entries, expenses, custom categories, push device tokens, notification logs, and active session tokens. No personal or financial records are retained after deletion.</p>
  </body>
</html>`;

const PRIVACY_POLICY_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>EMI Tracker - Privacy Policy</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; max-width: 720px; margin: 40px auto; padding: 0 20px; line-height: 1.6; color: #111827; }
    </style>
  </head>
  <body>
    <h1>Privacy Policy &mdash; EMI Tracker</h1>
    <p>EMI Tracker collects only the minimum data needed to track your loans, EMIs, income, and expenses: your email address for authentication, user-entered loan/income/expense records, your timezone/reminder preferences, and Android push notification tokens (if enabled).</p>
    <p>We do not read SMS messages, access bank accounts, or check credit scores. Data is encrypted in transit (HTTPS) and at rest. You can export all your data as JSON or permanently delete your account anytime from Settings.</p>
  </body>
</html>`;

export interface AccountRoutesOptions {
  accountService: AccountService;
  authenticate: preHandlerAsyncHookHandler;
}

export function registerAccountRoutes(app: FastifyInstance, options: AccountRoutesOptions): void {
  const { accountService, authenticate } = options;

  app.get("/v1/account/export", { preHandler: authenticate }, async (request, reply) => {
    const exported = await accountService.exportAccountData(request.userId);
    return reply
      .code(200)
      .header("content-disposition", 'attachment; filename="emi-tracker-export.json"')
      .send(exported);
  });

  app.delete("/v1/account", { preHandler: authenticate }, async (request, reply) => {
    await accountService.deleteAccount(request.userId);
    return reply.code(204).send();
  });

  app.get("/account-deletion", async (_request, reply) => {
    return reply.code(200).type("text/html; charset=utf-8").send(ACCOUNT_DELETION_HTML);
  });

  app.get("/privacy-policy", async (_request, reply) => {
    return reply.code(200).type("text/html; charset=utf-8").send(PRIVACY_POLICY_HTML);
  });
}
