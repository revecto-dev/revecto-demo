import { NodeHtmlMarkdown } from "node-html-markdown";
import { parse } from "node-html-parser";

const PAGES = ["index.html", "openui-chat/index.html", "templates/index.html", "editor/index.html"];

/**
 * The Markdown of a page: its `#root` `<main>` converted, or, when `#root` holds no `<main>`, its
 * title as a heading followed by its meta description. Ends in exactly one newline.
 */
export function pageMarkdown(html) {
  const page = parse(html);
  const main = page.querySelector("#root main");
  const markdown = main
    ? NodeHtmlMarkdown.translate(main.innerHTML)
    : `# ${page.querySelector("title")?.text ?? ""}\n\n${page.querySelector('meta[name="description"]')?.getAttribute("content") ?? ""}`;
  return `${markdown.trim()}\n`;
}

const text = (source) => (typeof source === "string" ? source : new TextDecoder().decode(source));

/**
 * Vite plugin that emits an `index.md` beside each of the four built page `index.html` files of the
 * client environment. It runs after the HTML plugin's own `generateBundle`, which emits the pages.
 */
export function markdownPages() {
  return {
    name: "markdown-pages",
    applyToEnvironment: (environment) => environment.name === "client",
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        for (const entry of Object.values(bundle)) {
          if (entry.type !== "asset" || !PAGES.includes(entry.fileName)) continue;
          this.emitFile({
            type: "asset",
            fileName: entry.fileName.replace(/\.html$/, ".md"),
            source: pageMarkdown(text(entry.source)),
          });
        }
      },
    },
  };
}
