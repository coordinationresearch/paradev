import { afterEach, describe, expect, mock, test } from "bun:test";
import { createWorkspaceStore } from "@superset/panes";
import { NEW_TAB_PANE } from "../../components/RightPaneNewTab/constants";
import type { PaneViewerData } from "../../types";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { act, cleanup, renderHook } = await import("@testing-library/react");
const { useNewTabWhileInUse } = await import("./useNewTabWhileInUse");

afterEach(cleanup);

const FILES = { kind: "files", data: { kind: "files" } } as const;

function arrive({
	isOpen,
	panes = [],
}: {
	isOpen: boolean;
	panes?: (typeof FILES | typeof NEW_TAB_PANE)[];
}) {
	const store = createWorkspaceStore<PaneViewerData>();
	for (const pane of panes) store.getState().addTab({ panes: [pane] });
	const props = { store, isOpen, enabled: true, close: mock() };
	const hook = renderHook(
		(current: typeof props) => useNewTabWhileInUse(current),
		{ initialProps: props },
	);
	return {
		store,
		close: props.close,
		show: (next: boolean) => hook.rerender({ ...props, isOpen: next }),
		kinds: () =>
			store
				.getState()
				.tabs.flatMap((tab) =>
					Object.values(tab.panes).map((pane) => pane.kind),
				),
	};
}

describe("useNewTabWhileInUse", () => {
	test("a session with nothing in its open panel shows the tools and stays open", () => {
		const empty = arrive({ isOpen: true });
		expect(empty.kinds()).toEqual(["new-tab"]);
		expect(empty.close).not.toHaveBeenCalled();

		const leftover = arrive({
			isOpen: true,
			panes: [NEW_TAB_PANE, NEW_TAB_PANE],
		});
		expect(leftover.kinds()).toEqual(["new-tab"]);
		expect(leftover.close).not.toHaveBeenCalled();
	});

	test("a hidden panel with nothing in it stays hidden and empty", () => {
		const { kinds, close } = arrive({ isOpen: false });
		expect(kinds()).toEqual([]);
		expect(close).not.toHaveBeenCalled();
	});

	test("closing the last tab leaves the panel open on the tools", () => {
		const { store, kinds, close } = arrive({ isOpen: true, panes: [FILES] });
		act(() => store.getState().removeTab(store.getState().tabs[0]?.id ?? ""));
		expect(kinds()).toEqual(["new-tab"]);
		expect(close).not.toHaveBeenCalled();
	});

	test("closing the tools closes the panel", () => {
		const { store, kinds, close } = arrive({ isOpen: true });
		act(() => store.getState().removeTab(store.getState().tabs[0]?.id ?? ""));
		expect(kinds()).toEqual([]);
		expect(close).toHaveBeenCalledTimes(1);
	});

	test("a leftover New Tab goes and the other tabs stay", () => {
		const { kinds, close } = arrive({
			isOpen: true,
			panes: [NEW_TAB_PANE, FILES, NEW_TAB_PANE],
		});
		expect(kinds()).toEqual(["files"]);
		expect(close).not.toHaveBeenCalled();
	});

	test("opening the empty panel by hand shows the tools", () => {
		const { show, kinds, close } = arrive({ isOpen: false });
		show(true);
		expect(kinds()).toEqual(["new-tab"]);
		expect(close).not.toHaveBeenCalled();
	});

	test("a New Tab goes once another tab is in front", () => {
		const { store, kinds } = arrive({ isOpen: true, panes: [FILES] });
		act(() => store.getState().addTab({ panes: [NEW_TAB_PANE] }));
		expect(kinds()).toEqual(["files", "new-tab"]);

		act(() =>
			store.getState().setActiveTab(store.getState().tabs[0]?.id ?? ""),
		);
		expect(kinds()).toEqual(["files"]);
	});
});
