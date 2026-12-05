const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const TOKEN_TIMEOUT_MS = 60000;
const FAILED_MESSAGE = "Verification failed. Reload and try again.";

function loadScript() {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.onload = resolve;
    script.onerror = () => reject(new Error(FAILED_MESSAGE));
    document.head.append(script);
  });
}

/**
 * Renders the widget, invisible until a challenge is needed, and returns `token()`, which gets a
 * fresh token per call. Every failure, and a challenge unanswered for 60 seconds, rejects with the
 * same message.
 */
export async function createVerifier(sitekey, container) {
  await loadScript();
  let pending = null;
  const fail = () => pending?.reject(new Error(FAILED_MESSAGE));
  const widget = window.turnstile.render(container, {
    sitekey,
    execution: "execute",
    appearance: "interaction-only",
    callback: (token) => pending?.resolve(token),
    "error-callback": fail,
    "timeout-callback": fail,
    "expired-callback": fail,
  });

  return {
    async token() {
      const token = new Promise((resolve, reject) => {
        pending = { resolve, reject };
      });
      const timer = setTimeout(fail, TOKEN_TIMEOUT_MS);
      try {
        window.turnstile.execute(widget);
        return await token;
      } finally {
        clearTimeout(timer);
        window.turnstile.reset(widget);
      }
    },
  };
}
