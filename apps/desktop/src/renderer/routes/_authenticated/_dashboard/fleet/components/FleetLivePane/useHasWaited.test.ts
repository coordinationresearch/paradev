import { afterEach, expect, jest, test } from "bun:test";
import { act, renderHook } from "@testing-library/react";
import { useHasWaited } from "./useHasWaited";

afterEach(() => {
	jest.useRealTimers();
});

test("a new limit counts from the start of the wait, and never takes it back", () => {
	jest.useFakeTimers();
	const { result, rerender, unmount } = renderHook(
		({ isWaiting, afterMs }) => useHasWaited(isWaiting, afterMs),
		{ initialProps: { isWaiting: true, afterMs: 100 } },
	);
	act(() => jest.advanceTimersByTime(80));
	expect(result.current).toBe(false);
	rerender({ isWaiting: true, afterMs: 30 });
	act(() => jest.advanceTimersByTime(1));
	expect(result.current).toBe(true);

	rerender({ isWaiting: true, afterMs: 100 });
	expect(result.current).toBe(true);

	rerender({ isWaiting: false, afterMs: 100 });
	expect(result.current).toBe(false);
	unmount();
});
