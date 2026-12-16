import { DEMOS } from "./landing/demos.js";
import { TEMPLATES } from "./templates/forms.js";

const NO_INPUT = { type: "object", properties: {} };
const READ_ONLY = { readOnlyHint: true };

/** The two read-only WebMCP tools every page registers. */
export const TOOLS = [
  {
    name: "list_demos",
    description:
      "Returns the three Revecto demos: what each one does, the Revecto API endpoint it calls, its page on this site and its runnable example on GitHub.",
    inputSchema: NO_INPUT,
    annotations: READ_ONLY,
    execute: async () => ({
      demos: DEMOS.map(({ id, name, line, method, path, href, example }) => ({
        id,
        name,
        summary: line,
        endpoint: `${method} ${path}`,
        page: new URL(href, location.origin).href,
        example: example.href,
      })),
    }),
  },
  {
    name: "list_templates",
    description:
      "Returns the four templates of the template gallery: name, description, paper size, form fields and the URL of their sample PDF. The form fields belong to this demo, not to the Revecto API.",
    inputSchema: NO_INPUT,
    annotations: READ_ONLY,
    execute: async () => ({
      templates: TEMPLATES.map(({ id, name, description, page, fields }) => ({
        id,
        name,
        description,
        paperSize: page,
        fields,
        samplePdf: new URL(`/samples/${id}.pdf`, location.origin).href,
      })),
    }),
  },
];

const warn = (error) => console.warn("WebMCP tool registration failed", error);

/**
 * Registers the tools on the first of `document.modelContext` and `navigator.modelContext` that has
 * a `registerTool` function, and does nothing when neither has one. A failed registration, thrown or
 * rejected, is logged and never thrown.
 */
export function registerDemoTools() {
  const context = [document.modelContext, navigator.modelContext].find((candidate) => typeof candidate?.registerTool === "function");
  if (!context) return;
  for (const tool of TOOLS) {
    try {
      Promise.resolve(context.registerTool(tool)).catch(warn);
    } catch (error) {
      warn(error);
    }
  }
}
