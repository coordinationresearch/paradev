import { afterAll, afterEach, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { createWorkspaceStore } from "@superset/panes";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
const { cleanup, renderHook } = await import("@testing-library/react");
const { useHadTab } = await import("./useHadTab");

afterEach(cleanup);
afterAll(async () => {
	if (!alreadyRegistered) await GlobalRegistrator.unregister();
});

test("a tab that opened and closed is remembered", () => {
	const store = createWorkspaceStore<{ url: string }>();
	const { result } = renderHook(() => useHadTab(store));
	expect(result.current.current).toBe(false);
	store.getState().addTab({
		id: "tab",
		panes: [{ id: "pane", kind: "browser", data: { url: "about:blank" } }],
	});
	store.getState().removeTab("tab");
	expect(store.getState().tabs).toEqual([]);
	expect(result.current.current).toBe(true);
});
