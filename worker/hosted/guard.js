import { verifyTurnstile } from "./turnstile.js";

/** The env var holding each demo's daily request limit. */
export const DAILY_LIMIT_VARS = {
  "openui-chat": "DAILY_LIMIT_CHAT",
  templates: "DAILY_LIMIT_TEMPLATES",
  playground: "DAILY_LIMIT_PLAYGROUND",
};

const defaultBudget = (env, demo) => env.BUDGET.get(env.BUDGET.idFromName(demo));

/**
 * Runs a demo request through Turnstile, the per-IP rate limit and the demo's daily budget, in that
 * order, stopping at the first that refuses. `env` is the resolved env and `limit` the parsed daily
 * limit. Gives `{ ok: true }`, `{ limited: "rate" | "daily" }`, or `{ response }` to return as is.
 */
export async function guard(request, env, demo, limit, deps = {}) {
  const remoteip = request.headers.get("CF-Connecting-IP");
  const verified = await verifyTurnstile(
    {
      token: request.headers.get("x-turnstile-token"),
      secret: env.TURNSTILE_SECRET,
      remoteip,
      hostname: env.TURNSTILE_HOSTNAME,
    },
    deps.fetch ?? fetch,
  );
  if (!verified) {
    return { response: Response.json({ error: "Verification failed. Reload and try again." }, { status: 403 }) };
  }

  const { success } = await env.RATE_LIMITER.limit({ key: `${remoteip ?? "unknown"}:${demo}` });
  if (!success) return { limited: "rate" };

  const { ok } = await (deps.getBudget ?? defaultBudget)(env, demo).reserve(limit);
  if (!ok) return { limited: "daily" };

  return { ok: true };
}
