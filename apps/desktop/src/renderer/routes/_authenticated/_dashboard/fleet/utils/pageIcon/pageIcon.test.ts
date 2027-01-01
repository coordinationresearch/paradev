import { expect, test } from "bun:test";
import { pageIcon, pageName } from ".";

test.each([
	["🎛️ View popover: verify", "🎛️", "View popover: verify"],
	["View popover: verify", "✅", "View popover: verify"],
	["Sidebar rows: grill round 2", "📄", "Sidebar rows: grill round 2"],
	["Tab icons: which look?", "🎨", "Tab icons: which look?"],
	["❓ Which one", "📄", "Which one"],
	["Email editor: plan", "🗺️", "Email editor: plan"],
	["Post draft card: mock", "🎨", "Post draft card: mock"],
	["Morning brief", "📄", "Morning brief"],
	["⌘K keys", "📄", "⌘K keys"],
	["🎛️", "🎛️", "🎛️"],
])("%p shows %s before its name", (title, icon, name) => {
	expect(pageIcon(title)).toBe(icon);
	expect(pageName(title)).toBe(name);
});

test("a page whose title isn't known yet has the plain one", () => {
	expect(pageIcon(undefined)).toBe("📄");
});
