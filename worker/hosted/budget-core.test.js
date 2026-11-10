import { describe, expect, it } from "vitest";
import { nextBudget } from "./budget-core.js";

describe("nextBudget", () => {
  it("starts at one without a state", () => {
    expect(nextBudget(undefined, "2026-11-05", 2)).toEqual({ state: { date: "2026-11-05", count: 1 }, ok: true });
  });

  it("counts within a date up to the limit", () => {
    expect(nextBudget({ date: "2026-11-05", count: 1 }, "2026-11-05", 2)).toEqual({
      state: { date: "2026-11-05", count: 2 },
      ok: true,
    });
  });

  it("refuses over the limit", () => {
    expect(nextBudget({ date: "2026-11-05", count: 2 }, "2026-11-05", 2)).toEqual({
      state: { date: "2026-11-05", count: 3 },
      ok: false,
    });
  });

  it("resets on a new UTC date", () => {
    expect(nextBudget({ date: "2026-11-05", count: 900 }, "2026-11-06", 2)).toEqual({
      state: { date: "2026-11-06", count: 1 },
      ok: true,
    });
  });
});
