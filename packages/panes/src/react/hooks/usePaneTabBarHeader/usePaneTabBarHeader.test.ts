import { expect, test } from "bun:test";
import { hasHeaderRoom, showsHeaderInTabBar } from "./usePaneTabBarHeader";

test("only a pane that asks, alone in its tab, leaves its header to the tab bar", () => {
	const page = { headerInTabBar: true };
	expect(showsHeaderInTabBar(page, null, true)).toBe(true);
	expect(showsHeaderInTabBar(page, "horizontal", true)).toBe(false);
	expect(showsHeaderInTabBar(page, null, false)).toBe(false);
	expect(showsHeaderInTabBar({}, null, true)).toBe(false);
	expect(showsHeaderInTabBar(undefined, null, true)).toBe(false);
});

test("a header leaves a narrow bar, and one whose ends are full, to its own row", () => {
	expect(hasHeaderRoom(597, [93])).toBe(true);
	expect(hasHeaderRoom(324, [93])).toBe(false);
	expect(hasHeaderRoom(908, [186, 446])).toBe(false);
	expect(hasHeaderRoom(360, [])).toBe(true);
	expect(hasHeaderRoom(300, [])).toBe(false);
	expect(hasHeaderRoom(300, [], "small")).toBe(true);
});
