import { describe, expect, it, vi } from "vitest";
import { parseEnv } from "@/config/env.js";
import {
  BrevoMailer,
  ConsoleMailer,
  createMailer,
  ResendMailer,
  SmtpMailer,
} from "@/lib/mailer.js";

const validDbUrl = "postgresql://postgres:postgres@localhost:5432/due_day?schema=public";
const validSecretA = "dev-access-secret-minimum-32-characters-long";
const validSecretB = "dev-refresh-secret-minimum-32-characters-long";

describe("mailer", () => {
  it("sends OTP email via injected SMTP transporter", async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: "msg-1" });
    const mailer = new SmtpMailer(
      {
        host: "smtp.example.com",
        port: 587,
        user: "user@example.com",
        pass: "secret",
        from: "Due Day <noreply@example.com>",
      },
      { sendMail },
    );

    await mailer.sendOtp({
      to: "user@example.com",
      code: "482910",
      expiresInMinutes: 10,
    });

    expect(sendMail).toHaveBeenCalledTimes(1);
    const callArg = sendMail.mock.calls[0]?.[0] as {
      from?: string;
      to?: string;
      subject?: string;
      text?: string;
      html?: string;
    };
    expect(callArg.from).toBe("Due Day <noreply@example.com>");
    expect(callArg.to).toBe("user@example.com");
    expect(callArg.subject).toContain("Due Day");
    expect(callArg.subject).toContain("verification code");
    expect(callArg.text).toContain("Due Day");
    expect(callArg.text).toContain("482910");
    expect(callArg.html).toContain("Due Day");
    expect(callArg.html).toContain("482910");
  });

  it("selects SmtpMailer when SMTP_HOST is configured and ConsoleMailer otherwise", () => {
    const devEnv = parseEnv({
      DATABASE_URL: validDbUrl,
      JWT_ACCESS_SECRET: validSecretA,
      JWT_REFRESH_SECRET: validSecretB,
    });
    expect(createMailer(devEnv)).toBeInstanceOf(ConsoleMailer);

    const smtpEnv = parseEnv({
      DATABASE_URL: validDbUrl,
      JWT_ACCESS_SECRET: validSecretA,
      JWT_REFRESH_SECRET: validSecretB,
      SMTP_HOST: "smtp.gmail.com",
      SMTP_PORT: "587",
      SMTP_USER: "sender@gmail.com",
      SMTP_PASS: "app-password",
    });
    expect(createMailer(smtpEnv)).toBeInstanceOf(SmtpMailer);

    const resendEnv = parseEnv({
      DATABASE_URL: validDbUrl,
      JWT_ACCESS_SECRET: validSecretA,
      JWT_REFRESH_SECRET: validSecretB,
      RESEND_API_KEY: "re_test_key",
      EMAIL_FROM: "Due Day <noreply@example.com>",
    });
    expect(createMailer(resendEnv)).toBeInstanceOf(ResendMailer);

    const brevoEnv = parseEnv({
      DATABASE_URL: validDbUrl,
      JWT_ACCESS_SECRET: validSecretA,
      JWT_REFRESH_SECRET: validSecretB,
      BREVO_API_KEY: "xkeysib-test-key",
      EMAIL_FROM: "Due Day <sender@gmail.com>",
    });
    expect(createMailer(brevoEnv)).toBeInstanceOf(BrevoMailer);
  });

  it("sends OTP email via Resend HTTPS API", async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ id: "email-1" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const mailer = new ResendMailer(
      {
        apiKey: "re_test_key",
        from: "Due Day <noreply@example.com>",
      },
      mockFetch,
    );

    await mailer.sendOtp({
      to: "user@example.com",
      code: "482910",
      expiresInMinutes: 10,
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] ?? [];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init?.method).toBe("POST");
    expect(typeof init?.body).toBe("string");
    const parsedBody = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
      from?: string;
      to?: string[];
      subject?: string;
      text?: string;
    };
    expect(parsedBody.from).toBe("Due Day <noreply@example.com>");
    expect(parsedBody.to).toEqual(["user@example.com"]);
    expect(parsedBody.subject).toContain("verification code");
    expect(parsedBody.text).toContain("482910");
  });

  it("sends OTP email via Brevo HTTPS API", async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ messageId: "<msg-1@brevo>" }), {
        status: 201,
        headers: { "content-type": "application/json" },
      }),
    );

    const mailer = new BrevoMailer(
      {
        apiKey: "xkeysib-test-key",
        from: "Due Day <sender@gmail.com>",
      },
      mockFetch,
    );

    await mailer.sendOtp({
      to: "user@example.com",
      code: "482910",
      expiresInMinutes: 10,
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] ?? [];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(init?.method).toBe("POST");
    expect(typeof init?.body).toBe("string");
    const parsedBody = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
      sender?: { name?: string; email?: string };
      to?: { email?: string }[];
      subject?: string;
      textContent?: string;
      htmlContent?: string;
    };
    expect(parsedBody.sender).toEqual({ name: "Due Day", email: "sender@gmail.com" });
    expect(parsedBody.to).toEqual([{ email: "user@example.com" }]);
    expect(parsedBody.subject).toContain("verification code");
    expect(parsedBody.textContent).toContain("482910");
    expect(parsedBody.htmlContent).toContain("482910");
  });
});
