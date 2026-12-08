import * as Sentry from "@sentry/react-native";
import { mobileEnv } from "@/lib/env";

let initialized = false;

export function initMobileSentry(): void {
  if (initialized || !mobileEnv.sentryDsn) {
    return;
  }

  Sentry.init({
    dsn: mobileEnv.sentryDsn,
    environment: mobileEnv.appEnv,
    sendDefaultPii: false,
    beforeSend(event) {
      if (event.user) {
        delete event.user.email;
        delete event.user.ip_address;
      }
      return event;
    },
  });

  initialized = true;
}

export function captureMobileError(error: unknown): void {
  if (initialized) {
    Sentry.captureException(error);
  }
}
