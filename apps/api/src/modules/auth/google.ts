import { OAuth2Client } from "google-auth-library";
import { serviceUnavailable, unauthorized } from "@/lib/errors.js";

export interface VerifiedGoogleIdentity {
  email: string;
  name: string | null;
}

export interface GoogleTokenVerifier {
  verifyIdToken(idToken: string): Promise<VerifiedGoogleIdentity>;
}

export function createGoogleTokenVerifier(clientId?: string): GoogleTokenVerifier {
  if (!clientId) {
    return {
      verifyIdToken: () =>
        Promise.reject(
          serviceUnavailable("Google Sign-In is not configured on this server", "GOOGLE_DISABLED"),
        ),
    };
  }

  const client = new OAuth2Client(clientId);

  return {
    async verifyIdToken(idToken: string): Promise<VerifiedGoogleIdentity> {
      try {
        const ticket = await client.verifyIdToken({
          idToken,
          audience: clientId,
        });
        const payload = ticket.getPayload();
        if (!payload?.email || !payload.email_verified) {
          throw unauthorized("Google account email is not verified", "INVALID_GOOGLE_TOKEN");
        }

        return {
          email: payload.email.trim().toLowerCase(),
          name: payload.name ?? null,
        };
      } catch (error) {
        if (error instanceof Error && error.name === "AppError") {
          throw error;
        }
        throw unauthorized("Invalid Google ID token", "INVALID_GOOGLE_TOKEN");
      }
    },
  };
}
