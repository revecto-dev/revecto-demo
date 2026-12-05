import { describe, expect, it } from "vitest";
import { beforeSend, sentryOptions } from "./sentry.js";

describe("beforeSend", () => {
  it("drops request data, breadcrumbs and extra, and truncates", () => {
    const event = beforeSend({
      message: "m".repeat(600),
      request: { data: "prompt" },
      breadcrumbs: [{ message: "prompt" }],
      extra: { body: "prompt" },
      exception: { values: [{ type: "Error", value: "v".repeat(600) }, { type: "Error" }] },
      tags: { kept: "yes" },
    });

    expect(event).toEqual({
      message: "m".repeat(500),
      exception: { values: [{ type: "Error", value: "v".repeat(500) }, { type: "Error" }] },
      tags: { kept: "yes" },
    });
  });
});

describe("sentryOptions", () => {
  it("reads the DSN, sends no PII or traces and removes the request-reading integrations", () => {
    const options = sentryOptions({ SENTRY_DSN: "dsn" });

    expect(options).toMatchObject({ dsn: "dsn", sendDefaultPii: false, tracesSampleRate: 0, beforeSend });
    const names = ["Dedupe", "RequestData", "HttpServer", "Console", "Fetch", "LinkedErrors"];
    const kept = options.integrations(names.map((name) => ({ name }))).map((i) => i.name);
    expect(kept).toEqual(["Dedupe", "LinkedErrors"]);
  });

  it("leaves reporting off without a DSN", () => {
    expect(sentryOptions({}).dsn).toBeUndefined();
  });
});
