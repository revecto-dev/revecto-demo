import { captureException, withSentry } from "@sentry/cloudflare";
import { handleHosted } from "./app.js";
import { sentryOptions } from "./sentry.js";

export { DailyBudget } from "./budget.js";

export default withSentry(sentryOptions, {
  fetch: (request, env) => handleHosted(request, env, { onError: (error) => captureException(error) }),
});
