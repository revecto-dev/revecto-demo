import { EXAMPLES } from "../links.js";

/** The three demos, in list order: what each one calls, where it lives and its preview screenshot. */
export const DEMOS = [
  {
    id: "chat",
    name: "Prompt to PDF",
    line: "Describe a document and get it back as a PDF.",
    method: "POST",
    path: "/v1/convert",
    href: "/openui-chat/",
    example: EXAMPLES.chat,
    preview: { src: "/previews/chat.webp", alt: "Prompt to PDF: a prompt for an invoice and the PDF it produced." },
  },
  {
    id: "templates",
    name: "Template gallery",
    line: "Pick a template, fill in its form, create the PDF.",
    method: "POST",
    path: "/v1/render",
    href: "/templates/",
    example: EXAMPLES.templates,
    preview: { src: "/previews/templates.webp", alt: "The template gallery: the invoice form beside its sample PDF." },
  },
  {
    id: "editor",
    name: "Template editor",
    line: "Edit the HTML and its sample data, see the PDF.",
    method: "POST",
    path: "/v1/convert",
    href: "/editor/",
    example: EXAMPLES.editor,
    preview: { src: "/previews/editor.webp", alt: "The template editor: the HTML source beside the rendered PDF." },
  },
];

/** The demo a `?demo=` query selects, or the first one when it names none. */
export function selectedDemo(search) {
  const id = new URLSearchParams(search).get("demo");
  return DEMOS.find((demo) => demo.id === id) ?? DEMOS[0];
}

/** The query string that selects `id`, keeping the other parameters. */
export function searchFor(search, id) {
  const params = new URLSearchParams(search);
  params.set("demo", id);
  return `?${params}`;
}
