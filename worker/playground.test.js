import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FORME_REFUSED_LINE, RENDER_FAILED_LINE, RENDER_TOO_LARGE_LINE } from "./config.js";
import { handlePlayground } from "./playground.js";

const env = { REVECTO_API_URL: "http://revecto.test", REVECTO_API_KEY: "test-key" };
const HTML = "<p>Hello</p>";
const RECEIPT_OPTIONS = { paper_size: "A5", tagged: false };

const pdf = (headers) => new Response("%PDF-1.7", { status: 200, headers });
const failure = (status, body) => Response.json(body ?? { error: "x" }, { status });

function setup(upstream = async () => pdf()) {
  const fakes = { fetch: vi.fn(upstream), now: vi.fn().mockReturnValueOnce(1000).mockReturnValueOnce(1312), onError: vi.fn() };
  fakes.deps = { fetch: fakes.fetch, now: fakes.now, onError: fakes.onError };
  return fakes;
}

const post = (fakes, body) =>
  handlePlayground(
    new Request("http://demo.test/playground/api/render", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    env,
    fakes.deps,
  );

const render = (body = {}, fakes = setup()) => post(fakes, { html: HTML, engine: "forme", ...body });
const sentBody = (fakes) => JSON.parse(fakes.fetch.mock.calls[0][1].body);

const expectJson = async (response, status, body) => {
  expect(response.status).toBe(status);
  expect(await response.json()).toEqual(body);
};

let log;
beforeEach(() => {
  log = vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("validation", () => {
  it.each([["not json"], ["null"], ["[]"], ['"<p>x</p>"']])("answers invalid request for the body %s", async (body) => {
    const fakes = setup();

    await expectJson(await post(fakes, body), 400, { error: "invalid request" });
    expect(fakes.fetch).not.toHaveBeenCalled();
  });

  it.each([[""], [undefined], [null], [7], [["<p>x</p>"]]])("refuses the html %j", async (html) => {
    const fakes = setup();

    await expectJson(await render({ html }, fakes), 400, { error: "html is invalid." });
    expect(fakes.fetch).not.toHaveBeenCalled();
  });

  it("caps the html at 102,400 UTF-8 bytes", async () => {
    await expectJson(await render({ html: "x".repeat(102401) }), 400, { error: "HTML is limited to 100 KB." });
    expect((await render({ html: "x".repeat(102400) })).status).toBe(200);
  });

  it("counts the html in UTF-8 bytes, not characters", async () => {
    await expectJson(await render({ html: "é".repeat(51201) }), 400, { error: "HTML is limited to 100 KB." });
    expect((await render({ html: "é".repeat(51200) })).status).toBe(200);
  });

  it.each([[undefined], ["Forme"], ["weasyprint"], [1]])("refuses the engine %j", async (engine) => {
    await expectJson(await render({ engine }), 400, { error: "engine is invalid." });
  });

  it("checks the engine before the options", async () => {
    await expectJson(await render({ engine: "x", options: { paper_size: "A3" } }), 400, { error: "engine is invalid." });
  });

  it("checks the html before the engine", async () => {
    await expectJson(await render({ html: "", engine: "x" }), 400, { error: "html is invalid." });
  });

  it.each([
    [null],
    [[]],
    ["A4"],
    [{}],
    [{ paper_size: "A3" }],
    [{ paper_size: "A4", landscape: true }],
    [{ paper_size: "Tabloid" }],
    [{ landscape: "true" }],
    [{ paper_size: "Letter", margin_top: "0.6in" }],
  ])("refuses the options %j", async (options) => {
    const fakes = setup();

    await expectJson(await render({ options }, fakes), 400, { error: "options is invalid." });
    expect(fakes.fetch).not.toHaveBeenCalled();
  });

  it.each([
    [RECEIPT_OPTIONS],
    [{ tagged: false, paper_size: "A5" }],
    [{ paper_size: "A4" }],
    [{ paper_size: "A5" }],
    [{ paper_size: "Letter" }],
    [{ paper_size: "Legal" }],
    [{ landscape: true }],
    [{ paper_size: "Letter", margin_top: "0.6in", margin_bottom: "0.6in" }],
  ])("accepts the options %j with either engine", async (options) => {
    expect((await render({ options })).status).toBe(200);
    expect((await render({ options, engine: "chromium" })).status).toBe(200);
  });
});

describe("filling the template with data", () => {
  it("escapes {{x}}, keeps {{{x}}} raw and sends the filled HTML", async () => {
    const fakes = setup();

    await render({ html: "<p>{{name}}</p>{{{note}}}", data: { name: "<Jane & Co>", note: "<b>Paid</b>" } }, fakes);

    expect(sentBody(fakes).html).toBe("<p>&lt;Jane &amp; Co&gt;</p><b>Paid</b>");
  });

  it("repeats sections over lists", async () => {
    const fakes = setup();

    await render({ html: "{{#items}}<li>{{.}}</li>{{/items}}", data: { items: ["a", "b"] } }, fakes);

    expect(sentBody(fakes).html).toBe("<li>a</li><li>b</li>");
  });

  it("renders no partials", async () => {
    const fakes = setup();

    await render({ html: "<p>{{> header}}x</p>", data: { header: "y" } }, fakes);

    expect(sentBody(fakes).html).toBe("<p>x</p>");
  });

  it("fills with {} when data is left out", async () => {
    const fakes = setup();

    await render({ html: "<p>{{missing}}ok</p>" }, fakes);

    expect(sentBody(fakes).html).toBe("<p>ok</p>");
  });

  it.each([[null], [[]], ["x"], [7]])("refuses the data %j", async (data) => {
    const fakes = setup();

    await expectJson(await render({ data }, fakes), 400, { error: "data must be a JSON object." });
    expect(fakes.fetch).not.toHaveBeenCalled();
  });

  it("caps the data at 32,768 UTF-8 bytes of JSON", async () => {
    const fill = (length) => ({ v: "x".repeat(length) });
    const overhead = JSON.stringify(fill(0)).length;

    await expectJson(await render({ data: fill(32769 - overhead) }), 400, { error: "Data is limited to 32 KB." });
    expect((await render({ data: fill(32768 - overhead) })).status).toBe(200);
  });

  it("refuses a template whose output passes 524,288 characters", async () => {
    const fakes = setup();
    const data = { v: "x".repeat(16384) };
    const html = "{{v}}".repeat(32);

    await expectJson(await render({ html: `${html}!`, data }, fakes), 400, { error: "The filled template is limited to 512 KB." });
    expect(fakes.fetch).not.toHaveBeenCalled();
    expect((await render({ html, data })).status).toBe(200);
  });

  it("refuses a template that takes more than 250,000 steps", async () => {
    const fakes = setup();
    const data = { rows: Array.from({ length: 600 }, () => ({})) };

    await expectJson(await render({ html: "{{#rows}}{{#rows}}{{/rows}}{{/rows}}", data }, fakes), 400, {
      error: "Filling the template takes more than 250,000 steps. Use fewer or smaller sections.",
    });
    expect(fakes.fetch).not.toHaveBeenCalled();
  });

  it("refuses an invalid template with Mustache's reason", async () => {
    const fakes = setup();

    await expectJson(await render({ html: "<p>{{#open}}</p>" }, fakes), 400, {
      error: 'The template is invalid: Unclosed section "open" at 16.',
    });
    expect(fakes.fetch).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
});

describe("the convert call", () => {
  it.each([["forme"], ["chromium"]])("posts { html, engine: %s } with the bearer key", async (engine) => {
    const fakes = setup();

    await render({ engine }, fakes);

    const [url, init] = fakes.fetch.mock.calls[0];
    expect(url).toBe("http://revecto.test/v1/convert");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ Authorization: "Bearer test-key", "Content-Type": "application/json" });
    expect(sentBody(fakes)).toEqual({ html: HTML, engine });
  });

  it("sends the receipt's options", async () => {
    const fakes = setup();

    await render({ options: RECEIPT_OPTIONS }, fakes);

    expect(sentBody(fakes)).toEqual({ html: HTML, engine: "forme", options: RECEIPT_OPTIONS });
  });

  it("answers with the PDF, its name, the engine and the render time", async () => {
    await expectJson(await render({ engine: "chromium" }), 200, {
      pdf_base64: btoa("%PDF-1.7"),
      filename: "playground.pdf",
      engine: "chromium",
      render_ms: 312,
      skipped: [],
    });
  });

  it("times the request and the reading of the PDF body", async () => {
    let time = 1000;
    const fakes = setup(async () => {
      time += 200;
      const response = pdf();
      const readBody = response.arrayBuffer.bind(response);
      response.arrayBuffer = async () => {
        time += 50;
        return readBody();
      };
      return response;
    });
    fakes.deps.now = () => time;

    const response = await render({}, fakes);

    expect((await response.json()).render_ms).toBe(250);
  });

  it("parses the skipped resources header", async () => {
    const headers = { "X-Skipped-Resources-Detail": "timeout=https://a.test/x.png status_404=https://b.test/y.css" };

    const response = await render({}, setup(async () => pdf(headers)));

    expect((await response.json()).skipped).toEqual([
      { reason: "timeout", url: "https://a.test/x.png" },
      { reason: "status_404", url: "https://b.test/y.css" },
    ]);
  });

  it("splits a skipped resource on its first =", async () => {
    const headers = { "X-Skipped-Resources-Detail": "blocked=https://a.test/x?a=1&b=2" };

    const response = await render({}, setup(async () => pdf(headers)));

    expect((await response.json()).skipped).toEqual([{ reason: "blocked", url: "https://a.test/x?a=1&b=2" }]);
  });

  it("logs one demo_render line per call", async () => {
    await render({ engine: "chromium" });

    expect(log.mock.calls).toEqual([["demo_render", { demo: "playground", engine: "chromium", status: 200, render_ms: 312 }]]);
  });

  it("logs nothing for an invalid request", async () => {
    await render({ html: "" });

    expect(log).not.toHaveBeenCalled();
  });
});

describe("responses", () => {
  it("passes a Forme refusal's unsupported features through without reporting it", async () => {
    const fakes = setup(async () => failure(422, { code: "unsupported_document", unsupported: ["box-shadow", "float"] }));

    await expectJson(await render({}, fakes), 422, { error: FORME_REFUSED_LINE, unsupported: ["box-shadow", "float"] });
    expect(fakes.onError).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith("demo_render", { demo: "playground", engine: "forme", status: 422, render_ms: null });
  });

  it.each([["render_deadline_exceeded"], ["engine_limit_exceeded"]])("maps a 422 %s to the too-large line", async (code) => {
    const fakes = setup(async () => failure(422, { code }));

    await expectJson(await render({ engine: "chromium" }, fakes), 422, {
      error: "This document is too large or too slow to render. Try a smaller one.",
    });
    expect(RENDER_TOO_LARGE_LINE).toBe("This document is too large or too slow to render. Try a smaller one.");
    expect(fakes.onError).toHaveBeenCalledOnce();
    expect(fakes.onError.mock.calls[0][0].message).toContain("422");
  });

  it.each([
    ["a 500", () => failure(500, { code: "conversion_failed" })],
    ["a 429", () => failure(429)],
    ["a 422 with another code", () => failure(422, { code: "other" })],
    ["a 422 without JSON", () => new Response("nope", { status: 422 })],
    ["a 400", () => failure(400)],
  ])("maps %s to 502 and reports it with its status", async (_, upstream) => {
    const fakes = setup(async () => upstream());

    await expectJson(await render({}, fakes), 502, { error: RENDER_FAILED_LINE });
    expect(fakes.onError).toHaveBeenCalledOnce();
    const [error] = fakes.onError.mock.calls[0];
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toContain(String(upstream().status));
    expect(log).toHaveBeenCalledWith("demo_render", { demo: "playground", engine: "forme", status: 502, render_ms: null });
  });

  it("maps a fetch error to 502 and reports the error", async () => {
    const error = new Error("network down");
    const fakes = setup(async () => {
      throw error;
    });

    await expectJson(await render({}, fakes), 502, { error: RENDER_FAILED_LINE });
    expect(fakes.onError).toHaveBeenCalledWith(error);
    expect(log).toHaveBeenCalledWith("demo_render", { demo: "playground", engine: "forme", status: 502, render_ms: null });
  });
});
