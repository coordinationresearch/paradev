import { afterEach, describe, expect, test } from "bun:test";
import type { FleetPageClient } from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetPageSession";

const { cleanup, renderHook, waitFor } = await import("@testing-library/react");
const { useShownTiming } = await import("./useShownTiming");

interface PaneProps {
	isVisible: boolean;
	viewId?: string;
}

function startPane(isVisible: boolean) {
	const shown: { ms: number; isAhead: boolean }[] = [];
	const client = {
		shown: (timing) => shown.push(timing),
	} as Partial<FleetPageClient> as FleetPageClient;
	const pane = renderHook(
		(props: PaneProps) => useShownTiming(client, props.isVisible, props.viewId),
		{ initialProps: { isVisible } as PaneProps },
	);
	return { shown, pane };
}

afterEach(cleanup);

describe("useShownTiming", () => {
	test("a page that loads after the click is timed once, not at its next version", () => {
		const { shown, pane } = startPane(true);
		pane.rerender({ isVisible: true, viewId: "view-1" });
		expect(shown).toEqual([]);
		pane.result.current("view-1");
		pane.result.current("view-2");
		expect(shown).toEqual([{ ms: expect.any(Number), isAhead: false }]);
	});

	test("a page that loaded out of sight is timed at each look", async () => {
		const { shown, pane } = startPane(false);
		pane.rerender({ isVisible: false, viewId: "view-1" });
		pane.result.current("view-1");
		expect(shown).toEqual([]);
		pane.rerender({ isVisible: true, viewId: "view-1" });
		const ahead = { ms: expect.any(Number), isAhead: true };
		await waitFor(() => expect(shown).toEqual([ahead]));
		pane.rerender({ isVisible: false, viewId: "view-1" });
		pane.rerender({ isVisible: true, viewId: "view-1" });
		await waitFor(() => expect(shown).toEqual([ahead, ahead]));
	});

	test("a tab the user left before its page loaded isn't timed", () => {
		const { shown, pane } = startPane(true);
		pane.rerender({ isVisible: false });
		pane.result.current("view-1");
		expect(shown).toEqual([]);
	});
});
