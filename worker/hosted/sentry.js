const MAX_TEXT_CHARS = 500;
const DROPPED_INTEGRATIONS = new Set(["RequestData", "HttpServer", "Console", "Fetch"]);

/** Removes everything that can hold a prompt or HTML from an error report. */
export function beforeSend(event) {
  delete event.request;
  delete event.breadcrumbs;
  delete event.extra;
  if (event.message) event.message = event.message.slice(0, MAX_TEXT_CHARS);
  for (const exception of event.exception?.values ?? []) {
    if (exception.value) exception.value = exception.value.slice(0, MAX_TEXT_CHARS);
  }
  return event;
}

/** SDK options; without `SENTRY_DSN` reporting is off. */
export const sentryOptions = (env) => ({
  dsn: env.SENTRY_DSN,
  sendDefaultPii: false,
  tracesSampleRate: 0,
  integrations: (defaults) => defaults.filter((integration) => !DROPPED_INTEGRATIONS.has(integration.name)),
  beforeSend,
});
