import * as Sentry from "@sentry/react-native";

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
if (dsn) {
  Sentry.init({
    dsn,
    sendDefaultPii: false,
    enableNativeCrashHandling: true,
    enableAppHangTracking: true,
    enableStallTracking: true,
    enableAppStartTracking: true,
    tracesSampleRate: 0.1,
    maxBreadcrumbs: 0,
    beforeSend(event) {
      delete event.request;
      delete event.user;
      delete event.extra;
      delete event.message;
      for (const error of event.exception?.values ?? []) {
        error.value = "Application error";
      }
      return event;
    },
    beforeSendTransaction(event) {
      delete event.request;
      delete event.user;
      delete event.extra;
      event.spans = event.spans?.filter(span => !span.op?.startsWith("http"));
      return event;
    },
  });
}

export function monitorRoot(root: React.ComponentType) {
  return dsn ? Sentry.wrap(root) : root;
}
