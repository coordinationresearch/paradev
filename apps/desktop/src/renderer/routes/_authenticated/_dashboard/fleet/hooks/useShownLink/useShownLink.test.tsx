import { afterEach, beforeEach, expect, jest, test } from "bun:test";
import { act, cleanup, renderHook } from "@testing-library/react";
import { type PaneLink, paneLinks } from "../../utils/paneLinks";
import { linkDelayMs, useShownLink } from "./useShownLink";

const START = new Date("2026-12-27T12:00:00Z");

beforeEach(() => {
	jest.useFakeTimers();
	jest.setSystemTime(START);
});
afterEach(() => {
	cleanup();
	jest.useRealTimers();
});

const report = (phase: PaneLink["phase"]) =>
	paneLinks.report("pane", {
		workspaceId: "w",
		phase,
		since: START.getTime(),
		savedAt: null,
		wasLive: false,
	});
const pass = (ms: number) => act(() => void jest.advanceTimersByTime(ms));

test("a wait shows after 2 s, and an ordinary catch-up never does", () => {
	expect(linkDelayMs({ phase: "waiting", since: 1_000 }, 1_500)).toBe(1_500);
	expect(linkDelayMs({ phase: "waiting", since: 1_000 }, 9_000)).toBe(0);
	expect(linkDelayMs({ phase: "catching-up", since: 1_000 }, 4_000)).toBe(
		3_000,
	);
});

test("a short drop shows nothing", () => {
	const { result } = renderHook(() => useShownLink("w"));
	let clear = () => {};
	act(() => {
		clear = report("waiting");
	});
	pass(1_900);
	expect(result.current.link).not.toBeNull();
	act(() => clear());
	pass(10_000);
	expect(result.current.shown).toBeNull();
});

test("once shown it stays through catching up, and the next drop waits again", () => {
	const { result } = renderHook(() => useShownLink("w"));
	let clear = () => {};
	act(() => {
		clear = report("waiting");
	});
	pass(2_000);
	expect(result.current.shown?.phase).toBe("waiting");
	act(() => {
		clear = report("catching-up");
	});
	expect(result.current.shown?.phase).toBe("catching-up");
	act(() => clear());
	expect(result.current.shown).toBeNull();
	jest.setSystemTime(START);
	act(() => {
		clear = report("waiting");
	});
	expect(result.current.shown).toBeNull();
	act(() => clear());
});
