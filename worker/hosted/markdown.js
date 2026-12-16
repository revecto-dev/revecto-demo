const MARKDOWN_TYPE = "text/markdown; charset=utf-8";

/** The page paths the Worker serves itself, each with an `index.md` beside its `index.html`. */
export const PAGE_PATHS = ["/", "/openui-chat/", "/templates/", "/editor/"];

/** Whether an `Accept` header lists `text/markdown` with a `q` absent or above 0. */
export function wantsMarkdown(accept) {
  if (!accept) return false;
  return accept.split(",").some((range) => {
    const [type, ...params] = range.split(";").map((part) => part.trim());
    if (type.toLowerCase() !== "text/markdown") return false;
    const q = params.find((param) => /^q\s*=/i.test(param));
    return q === undefined || Number(q.split("=")[1]) > 0;
  });
}

/** Copies a response, keeping its status, body and headers, with `Accept` added to `Vary`. */
function varyOnAccept(response) {
  const out = new Response(response.body, response);
  const vary = out.headers.get("Vary");
  const listed = vary?.split(",").map((value) => value.trim().toLowerCase()) ?? [];
  if (!listed.includes("accept") && !listed.includes("*")) out.headers.set("Vary", vary ? `${vary}, Accept` : "Accept");
  return out;
}

/**
 * Serves a page path from `assets`: its `index.md` as `text/markdown` when the request accepts
 * Markdown and that asset exists, the page otherwise. Either way the response varies on `Accept`.
 */
export async function servePage(request, assets) {
  if (wantsMarkdown(request.headers.get("Accept"))) {
    const url = new URL(request.url);
    url.pathname = `${url.pathname}index.md`;
    const markdown = await assets.fetch(new Request(url, { method: request.method, headers: request.headers }));
    if (markdown.status !== 404) {
      const out = varyOnAccept(markdown);
      out.headers.set("Content-Type", MARKDOWN_TYPE);
      return out;
    }
    await markdown.body?.cancel();
  }
  return varyOnAccept(await assets.fetch(request));
}
