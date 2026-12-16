// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEMOS } from "./landing/demos.js";
import { TEMPLATES } from "./templates/forms.js";
import { TOOLS, registerDemoTools } from "./webmcp.js";

const ORIGIN = "http://localhost:3000";
const SRC = dirname(fileURLToPath(import.meta.url));
const LIST_DEMOS =
  "Returns the three Revecto demos: what each one does, the Revecto API endpoint it calls, its page on this site and its runnable example on GitHub.";
const LIST_TEMPLATES =
  "Returns the four templates of the template gallery: name, description, paper size, form fields and the URL of their sample PDF. The form fields belong to this demo, not to the Revecto API.";

const setContext = (target, value) => Object.defineProperty(target, "modelContext", { configurable: true, value });
const fakeContext = (registerTool = vi.fn()) => ({ registerTool });
const registeredNames = (context) => context.registerTool.mock.calls.map(([tool]) => tool.name);
const tool = (name) => TOOLS.find((t) => t.name === name);

afterEach(() => {
  delete document.modelContext;
  delete navigator.modelContext;
  vi.restoreAllMocks();
});

describe("TOOLS", () => {
  it("holds the two tools with their approved descriptions", () => {
    expect(TOOLS.map(({ name, description }) => [name, description])).toEqual([
      ["list_demos", LIST_DEMOS],
      ["list_templates", LIST_TEMPLATES],
    ]);
  });

  it.each(["list_demos", "list_templates"])("gives %s no input and marks it read-only", (name) => {
    expect(tool(name).inputSchema).toEqual({ type: "object", properties: {} });
    expect(tool(name).annotations).toEqual({ readOnlyHint: true });
  });

  it("lists every demo with absolute page URLs", async () => {
    const { demos } = await tool("list_demos").execute();

    expect(demos).toEqual(
      DEMOS.map((demo) => ({
        id: demo.id,
        name: demo.name,
        summary: demo.line,
        endpoint: `${demo.method} ${demo.path}`,
        page: `${ORIGIN}${demo.href}`,
        example: demo.example.href,
      })),
    );
    expect(demos.map((demo) => demo.page)).toEqual([
      `${ORIGIN}/openui-chat/`,
      `${ORIGIN}/templates/`,
      `${ORIGIN}/editor/`,
    ]);
  });

  it("lists every template with its sample PDF URL", async () => {
    const { templates } = await tool("list_templates").execute();

    expect(templates).toEqual(
      TEMPLATES.map((template) => ({
        id: template.id,
        name: template.name,
        description: template.description,
        paperSize: template.page,
        fields: template.fields,
        samplePdf: `${ORIGIN}/samples/${template.id}.pdf`,
      })),
    );
    expect(templates).toHaveLength(4);
  });
});

describe("registerDemoTools", () => {
  it("registers both tools on document.modelContext first", () => {
    const onDocument = fakeContext();
    const onNavigator = fakeContext();
    setContext(document, onDocument);
    setContext(navigator, onNavigator);

    registerDemoTools();

    expect(registeredNames(onDocument)).toEqual(["list_demos", "list_templates"]);
    expect(onDocument.registerTool.mock.calls.map(([t]) => t)).toEqual(TOOLS);
    expect(onNavigator.registerTool).not.toHaveBeenCalled();
  });

  it("falls back to navigator.modelContext without document.modelContext", () => {
    const onNavigator = fakeContext();
    setContext(navigator, onNavigator);

    registerDemoTools();

    expect(registeredNames(onNavigator)).toEqual(["list_demos", "list_templates"]);
  });

  it("uses navigator.modelContext when document.modelContext has no registerTool", () => {
    const onNavigator = fakeContext();
    setContext(document, { getTools: vi.fn(), executeTool: vi.fn() });
    setContext(navigator, onNavigator);

    registerDemoTools();

    expect(registeredNames(onNavigator)).toEqual(["list_demos", "list_templates"]);
  });

  it("does nothing when neither has a registerTool function", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    setContext(document, { registerTool: "no" });
    setContext(navigator, {});

    expect(() => registerDemoTools()).not.toThrow();
    delete document.modelContext;
    delete navigator.modelContext;
    expect(() => registerDemoTools()).not.toThrow();
    expect(warn).not.toHaveBeenCalled();
  });

  it("logs a rejected registration", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = new Error("refused");
    setContext(document, fakeContext(vi.fn(() => Promise.reject(error))));

    registerDemoTools();
    await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(2));

    expect(warn).toHaveBeenCalledWith("WebMCP tool registration failed", error);
  });

  it("logs a thrown registration and registers the next tool", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = new Error("thrown");
    const context = fakeContext(vi.fn().mockImplementationOnce(() => {
      throw error;
    }));
    setContext(document, context);

    expect(() => registerDemoTools()).not.toThrow();
    expect(warn).toHaveBeenCalledWith("WebMCP tool registration failed", error);
    expect(registeredNames(context)).toEqual(["list_demos", "list_templates"]);
  });
});

describe("page entries", () => {
  it.each([
    ["landing/main.jsx", "../webmcp.js"],
    ["main.jsx", "./webmcp.js"],
    ["templates/main.jsx", "../webmcp.js"],
    ["editor/main.jsx", "../webmcp.js"],
  ])("%s registers the tools once, after rendering", (entry, specifier) => {
    const source = readFileSync(join(SRC, entry), "utf8");

    expect(source).toContain(`import { registerDemoTools } from "${specifier}";`);
    expect(source.match(/registerDemoTools\(\)/g)).toHaveLength(1);
    const render = source.search(/createRoot\([^)]*\)\)?\.render\(/);
    expect(render).toBeGreaterThan(-1);
    expect(source.indexOf("registerDemoTools()")).toBeGreaterThan(render);
  });
});
