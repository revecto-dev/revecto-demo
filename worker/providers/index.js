import { DEFAULT_MODEL } from "../config.js";
import { createProvider as createAnthropic } from "./anthropic.js";
import { createProvider as createWorkersAi } from "./workers-ai.js";

const ADAPTERS = new Map([
  ["anthropic", { create: createAnthropic, keys: ["ANTHROPIC_API_KEY"] }],
  ["workers-ai", { create: createWorkersAi, keys: ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_AI_TOKEN"] }],
]);

/** Splits `provider:model` at the first colon; model ids can hold further colons. An empty value is the default. */
function resolve(model) {
  const value = model || DEFAULT_MODEL;
  const colon = value.indexOf(":");
  const adapter = ADAPTERS.get(value.slice(0, colon));
  const id = value.slice(colon + 1);
  if (colon < 0 || !adapter || !id) throw new Error(`unknown model: ${value}`);
  return { adapter, id };
}

/** The env keys a model needs. Throws on an unknown provider prefix. */
export const requiredKeys = (model) => resolve(model).adapter.keys;

/** The provider `env.MODEL` selects. Throws on an unknown provider prefix. */
export function createProviderFromEnv(env, deps = {}) {
  const { adapter, id } = resolve(env.MODEL);
  return adapter.create(env, { ...deps, model: id });
}
