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
