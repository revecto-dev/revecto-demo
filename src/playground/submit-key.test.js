import { describe, expect, it, vi } from "vitest";
import { submitBinding } from "./submit-key.js";

describe("submitBinding", () => {
  it("binds Mod-Enter and stops the key's default handling", () => {
    const binding = submitBinding({ current: () => {} });

    expect(binding.key).toBe("Mod-Enter");
    expect(binding.preventDefault).toBe(true);
  });

  it("calls the ref's current function once and handles the key", () => {
    const ref = { current: vi.fn() };

    expect(submitBinding(ref).run()).toBe(true);
    expect(ref.current).toHaveBeenCalledTimes(1);
  });

  it("calls the function the ref holds when the key is pressed", () => {
    const first = vi.fn();
    const second = vi.fn();
    const ref = { current: first };
    const binding = submitBinding(ref);
    ref.current = second;

    binding.run();

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
