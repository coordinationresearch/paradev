// Not a .test file: its module mocks would reach every other test in the
// process, so fleet/check.sh runs it by path, alone.
import { expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();

const row = (id: string) => ({
	workspace: { id, name: id, projectName: "Memo", branch: id },
	label: id,
	title: id,
	isCurrent: false,
});
let scope: string | null = null;

mock.module(
	"renderer/commandPalette/ui/WorkspaceList/hooks/useSwitcherGroups",
	() => ({
		useSwitcherGroups: () => ({
			groups: [{ id: "recent", rows: [row("a"), row("b")] }],
			query: { text: "", scope },
			messages: { byWorkspace: new Map(), reading: false },
		}),
	}),
);
mock.module(
	"renderer/routes/_authenticated/_dashboard/components/NavigationControls/components/HistoryDropdown/hooks/useRecentlyViewed",
	() => ({
		useRecentlyViewed: () => [{ type: "workspace", entityId: "b" }],
	}),
);

const { cleanup, renderHook } = await import("@testing-library/react");
const { useFleetSearch } = await import("./useFleetSearch");

test.each([
	null,
	"all",
])("a list of commands has no sessions in it (%p)", (of) => {
	scope = of;
	const listed = (enabled: boolean) =>
		renderHook(() => useFleetSearch("", enabled)).result.current;
	expect(listed(true).first).toBeDefined();
	const { named, rest, firstNamed, sessionsOnly } = listed(false);
	expect([...named, ...rest]).toEqual([]);
	expect(firstNamed).toBeUndefined();
	expect(sessionsOnly).toBe(false);
	cleanup();
});
