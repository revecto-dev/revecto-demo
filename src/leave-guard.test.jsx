// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { useLeaveGuard } from "./leave-guard.js";

function Guarded({ active }) {
  useLeaveGuard(active);
  return null;
}

const leave = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

afterEach(cleanup);

describe("useLeaveGuard", () => {
  it("asks to confirm leaving only while active", () => {
    const { rerender, unmount } = render(<Guarded active={false} />);
    expect(leave()).toBe(false);

    rerender(<Guarded active />);
    expect(leave()).toBe(true);

    rerender(<Guarded active={false} />);
    expect(leave()).toBe(false);

    rerender(<Guarded active />);
    unmount();
    expect(leave()).toBe(false);
  });
});
