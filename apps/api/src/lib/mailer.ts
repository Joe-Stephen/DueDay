import nodemailer, { type Transporter } from "nodemailer";
import type { AppEnv } from "@/config/env.js";

export interface SendOtpEmailInput {
  to: string;
  code: string;
  expiresInMinutes: number;
}

export interface Mailer {
  sendOtp(input: SendOtpEmailInput): Promise<void>;
}

export class ConsoleMailer implements Mailer {
  private readonly nodeEnv: "development" | "test" | "production";

  public constructor(nodeEnv: "development" | "test" | "production") {
    this.nodeEnv = nodeEnv;
  }

  public sendOtp(input: SendOtpEmailInput): Promise<void> {
    if (this.nodeEnv === "development") {
      console.info(
        `[DEV MAIL] OTP for ${input.to}: ${input.code} (expires in ${input.expiresInMinutes} min)`,
      );
      return Promise.resolve();
    }

    if (this.nodeEnv === "test") {
      return Promise.resolve();
    }

    return Promise.reject(new Error("SMTP/email provider is not configured for production"));
  }
}

function buildOtpEmailContent(input: SendOtpEmailInput): {
  subject: string;
  text: string;
  html: string;
} {
  return {
    subject: "Your Due Day verification code",
    text: `Your Due Day verification code is ${input.code}. It expires in ${input.expiresInMinutes} minutes. If you did not request this, you can safely ignore this email.`,
    html: `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:480px;margin:0 auto;padding:24px;">
  <h2 style="margin:0 0 12px;color:#0F766E;">Due Day</h2>
  <p style="margin:0 0 16px;color:#111827;">Use the verification code below to sign in:</p>
  <p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:0 0 16px;color:#0F172A;">${input.code}</p>
  <p style="margin:0;color:#475569;font-size:13px;">This code expires in ${input.expiresInMinutes} minutes. If you did not request this, you can ignore this email.</p>
</div>`,
  };
}

export interface SmtpMailerConfig {
  host: string;
  port: number;
  secure?: boolean;
  user?: string;
  pass?: string;
  from: string;
}

export class SmtpMailer implements Mailer {
  private readonly transporter: Pick<Transporter, "sendMail">;
  private readonly from: string;

  public constructor(config: SmtpMailerConfig, customTransporter?: Pick<Transporter, "sendMail">) {
    this.from = config.from;
    this.transporter =
      customTransporter ??
      nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure ?? config.port === 465,
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 15_000,
        ...(config.user && config.pass ? { auth: { user: config.user, pass: config.pass } } : {}),
      });
  }

  public async sendOtp(input: SendOtpEmailInput): Promise<void> {
    const content = buildOtpEmailContent(input);
    await this.transporter.sendMail({
      from: this.from,
      to: input.to,
      ...content,
    });
  }
}

export interface ResendMailerConfig {
  apiKey: string;
  from: string;
}

export class ResendMailer implements Mailer {
  private readonly apiKey: string;
  private readonly from: string;
  private readonly fetchImpl: typeof fetch;

  public constructor(config: ResendMailerConfig, fetchImpl: typeof fetch = fetch) {
    this.apiKey = config.apiKey;
    this.from = config.from;
    this.fetchImpl = fetchImpl;
  }

  public async sendOtp(input: SendOtpEmailInput): Promise<void> {
    const content = buildOtpEmailContent(input);
    const response = await this.fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: this.from,
        to: [input.to],
        ...content,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new Error(
        `Resend email delivery failed (${response.status}): ${errorText || response.statusText}`,
      );
    }
  }
}

export interface BrevoMailerConfig {
  apiKey: string;
  from: string;
}

function parseFromAddress(from: string): { email: string; name?: string } {
  const trimmed = from.trim();
  const angleMatch = /^(.*)<([^<>]+)>$/.exec(trimmed);
  if (angleMatch) {
    const rawName = (angleMatch[1] ?? "").trim().replace(/^"(.*)"$/, "$1").trim();
    const email = (angleMatch[2] ?? "").trim();
    return rawName ? { name: rawName, email } : { email };
  }
  return { email: trimmed };
}

export class BrevoMailer implements Mailer {
  private readonly apiKey: string;
  private readonly sender: { email: string; name?: string };
  private readonly fetchImpl: typeof fetch;

  public constructor(config: BrevoMailerConfig, fetchImpl: typeof fetch = fetch) {
    this.apiKey = config.apiKey;
    this.sender = parseFromAddress(config.from);
    this.fetchImpl = fetchImpl;
  }

  public async sendOtp(input: SendOtpEmailInput): Promise<void> {
    const content = buildOtpEmailContent(input);
    const response = await this.fetchImpl("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": this.apiKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: this.sender,
        to: [{ email: input.to }],
        subject: content.subject,
        textContent: content.text,
        htmlContent: content.html,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new Error(
        `Brevo email delivery failed (${response.status}): ${errorText || response.statusText}`,
      );
    }
  }
}

export function createMailer(env: AppEnv): Mailer {
  if (env.BREVO_API_KEY) {
    const from = env.EMAIL_FROM ?? env.SMTP_FROM ?? env.SMTP_USER;
    if (!from) {
      throw new Error("EMAIL_FROM or SMTP_FROM must be configured when BREVO_API_KEY is set");
    }

    return new BrevoMailer({
      apiKey: env.BREVO_API_KEY,
      from,
    });
  }

  if (env.RESEND_API_KEY) {
    const from = env.EMAIL_FROM ?? env.SMTP_FROM;
    if (!from) {
      throw new Error("EMAIL_FROM or SMTP_FROM must be configured when RESEND_API_KEY is set");
    }

    return new ResendMailer({
      apiKey: env.RESEND_API_KEY,
      from,
    });
  }

  if (env.SMTP_HOST) {
    const from = env.EMAIL_FROM ?? env.SMTP_FROM ?? env.SMTP_USER;
    if (!from) {
      throw new Error("SMTP_FROM or SMTP_USER must be configured when SMTP_HOST is set");
    }

    return new SmtpMailer({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
      from,
    });
  }

  return new ConsoleMailer(env.NODE_ENV);
}
