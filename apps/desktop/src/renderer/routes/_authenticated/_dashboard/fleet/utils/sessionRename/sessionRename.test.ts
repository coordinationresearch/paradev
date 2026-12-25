import { describe, expect, test } from "bun:test";
import { editableName, editPrefix, renamedTo } from "./sessionRename";

describe("editableName", () => {
	test.each([
		["🏃 📝 Sample article 🟢 12m · done ~3:30", "📝 Sample article"],
		["📝 Sample article ⏳ 3h", "📝 Sample article"],
		["📝 Sample article", "📝 Sample article"],
		["🚨 👀 📝 Sample article ⏳ 2h", "📝 Sample article"],
		["👀 ⭐ 📝 Sample article ⏳ 2h", "📝 Sample article"],
		["✋ Status check ⏳ 6h", "Status check"],
		["🔥 Hot path", "🔥 Hot path"],
		["local", "local"],
	])("%s", (name, own) => {
		expect(editableName(name)).toBe(own);
	});
});

describe("editPrefix", () => {
	test.each([
		["🚨 👀 📝 Sample article ⏳ 2h", "🚨 👀"],
		["👀 ⭐ 📝 Sample article ⏳ 2h", "⭐ 👀"],
		["🏃 📝 Sample article 🟢 12m · done ~3:30", "🏃"],
		["📝 Sample article", ""],
	])("%s", (name, prefix) => {
		expect(editPrefix(name)).toBe(prefix);
	});
});

describe("renamedTo", () => {
	test("keeps the stage icon and the tag around the new name", () => {
		expect(
			renamedTo("🏃 📝 Sample article 🟢 12m · done ~3:30", "🚀 Launch post"),
		).toBe("🏃 🚀 Launch post 🟢 12m · done ~3:30");
		expect(renamedTo("⚙️ 📝 Sample article 🟢 12m", "Launch")).toBe(
			"⚙️ Launch 🟢 12m",
		);
	});

	test("a new name keeps the priority mark, and a typed mark sets it", () => {
		const marked = "🚨 👀 📝 Sample article ⏳ 2h";
		expect(renamedTo(marked, "📝 Draft launch")).toBe(
			"🚨 👀 📝 Draft launch ⏳ 2h",
		);
		expect(renamedTo(marked, "Launch")).toBe("🚨 👀 Launch ⏳ 2h");
		expect(renamedTo(marked, "⭐ 📝 Sample article")).toBe(
			"⭐ 👀 📝 Sample article ⏳ 2h",
		);
		expect(
			renamedTo("👀 📝 Sample article ⏳ 2h", "⭐ 📝 Sample article"),
		).toBe("⭐ 👀 📝 Sample article ⏳ 2h");
	});

	test("tidies spaces", () => {
		expect(renamedTo("📝 Sample article", "  📝  Draft   launch ")).toBe(
			"📝 Draft launch",
		);
	});

	test("saves nothing when empty or unchanged", () => {
		expect(renamedTo("📝 Sample article ⏳ 3h", "   ")).toBeNull();
		expect(
			renamedTo("📝 Sample article ⏳ 3h", "📝 Sample article"),
		).toBeNull();
		expect(
			renamedTo("🚨 👀 📝 Sample article", "📝 Sample article"),
		).toBeNull();
		expect(
			renamedTo("🚨 👀 📝 Sample article", "🚨 📝 Sample article"),
		).toBeNull();
	});
});
