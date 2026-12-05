import { describe, expect, it } from "vitest";
import { historyFormat } from "./history-format.js";

describe("historyFormat.toApi", () => {
  it("replaces PDF and error tool content with summaries, marks errors and keeps other messages", () => {
    const user = { id: "u1", role: "user", content: "make a PDF" };
    const assistant = {
      id: "a1",
      role: "assistant",
      content: "",
      toolCalls: [{ id: "c1", type: "function", function: { name: "render_pdf", arguments: "{}" } }],
    };
    const pdf = {
      id: "t1",
      role: "tool",
      toolCallId: "c1",
      content: JSON.stringify({ filename: "a.pdf", bytes: 3, pdf_base64: "QUJD" }),
    };
    const failed = {
      id: "t2",
      role: "tool",
      toolCallId: "c2",
      content: JSON.stringify({ error: "422: bad" }),
    };
    const plain = { id: "t3", role: "tool", toolCallId: "c3", content: "plain" };

    expect(historyFormat.toApi([user, assistant, pdf, failed, plain])).toEqual([
      user,
      assistant,
      { ...pdf, content: "Saved a.pdf (3 bytes)" },
      { ...failed, content: "422: bad", error: "422: bad" },
      plain,
    ]);
  });
});
