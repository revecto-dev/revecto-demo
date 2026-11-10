const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Checks a Turnstile token with Siteverify, and the host it was solved on. An unreachable Siteverify is a failure. */
export async function verifyTurnstile({ token, secret, remoteip, hostname }, doFetch) {
  if (!token) return false;
  const form = new URLSearchParams({ secret, response: token });
  if (remoteip) form.set("remoteip", remoteip);
  try {
    const response = await doFetch(SITEVERIFY_URL, { method: "POST", body: form });
    const result = await response.json();
    return result.success === true && result.hostname === hostname;
  } catch {
    return false;
  }
}
