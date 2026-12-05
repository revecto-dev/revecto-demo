import { createVerifier } from "./turnstile.js";

async function loadVerifier() {
  const response = await fetch("/api/config").catch(() => null);
  if (response?.status !== 200) return null;
  const { turnstileSiteKey } = await response.json();
  const container = document.createElement("div");
  container.className = "turnstile-widget";
  document.body.append(container);
  return createVerifier(turnstileSiteKey, container);
}

// Loaded once, on import. A rejection is held until a call awaits it, which then rejects with it.
const verifier = loadVerifier();
verifier.catch(() => {});

/** `fetch` with a fresh Turnstile token in `x-turnstile-token` when the server configures a widget. */
export async function verifiedFetch(input, init) {
  const widget = await verifier;
  if (widget === null) return fetch(input, init);
  return fetch(input, { ...init, headers: { ...init?.headers, "x-turnstile-token": await widget.token() } });
}
