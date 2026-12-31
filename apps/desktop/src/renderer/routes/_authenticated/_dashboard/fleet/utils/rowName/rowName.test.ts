import { describe, expect, test } from "bun:test";
import { shortTag, splitTag } from "./rowName";

describe("splitTag", () => {
	test.each([
		["📝 Sample article 🟢 12m · done ~3:30", "📝 Sample article", "🟢 12m · done ~3:30"],
		["📝 Sample article 🟢 40m", "📝 Sample article", "🟢 40m"],
		["📝 Sample article 🟠 3m", "📝 Sample article", "🟠 3m"],
		["📝 Sample article 🔴 8h late", "📝 Sample article", "🔴 8h late"],
		["📝 Sample article 🔴 due now", "📝 Sample article", "🔴 due now"],
		["📝 Sample article 🟢 1h15m", "📝 Sample article", "🟢 1h15m"],
		["📝 Sample article ⏳ 3h", "📝 Sample article", "⏳ 3h"],
		["📝 Sample article ⏳ 1.5h", "📝 Sample article", "⏳ 1.5h"],
		["📝 Sample article ⚠️ limit", "📝 Sample article", "⚠️ limit"],
		["🚨 👀 📝 Sample article ⏳ 2h", "🚨 👀 📝 Sample article", "⏳ 2h"],
	])("splits the hook's tag off %s", (name, label, tag) => {
		expect(splitTag(name)).toEqual({ label, tag });
		expect(`${label} ${tag}`).toBe(name);
	});

	test("reads the older clock form", () => {
		expect(splitTag("🔨 Build 2:10")).toEqual({
			label: "🔨 Build",
			tag: "2:10",
		});
	});

	test("leaves a name with no tag whole", () => {
		expect(splitTag("📝 Sample article")).toEqual({
			label: "📝 Sample article",
			tag: "",
		});
		expect(splitTag("")).toEqual({ label: "", tag: "" });
	});

	test("a name that ends in a plain span keeps it", () => {
		expect(splitTag("😴 Sleep 3h")).toEqual({ label: "😴 Sleep 3h", tag: "" });
		expect(splitTag("Retry in 40m late")).toEqual({
			label: "Retry in 40m late",
			tag: "",
		});
	});
});

describe("shortTag", () => {
	test("splits off the finish time", () => {
		expect(shortTag("🟢 40m · done ~7:00")).toEqual({
			head: "40m",
			finish: "done ~7:00",
			tone: "onTime",
		});
	});

	test.each([
		["🟢 1h15m", "1.3h", "onTime"],
		["🔴 1h15m late", "1.2h late", "late"],
		["🟠 3m", "3m", "soon"],
		["🔴 8h late", "8h late", "late"],
		["🔴 due now", "due now", "late"],
		["⏳ 3h", "3h", "waited"],
		["⚠️ limit", "limit", "soon"],
		["2:10", "2:10", "waited"],
		["", "", "waited"],
	] as const)("%s is its number and a tone", (tag, head, tone) => {
		expect(shortTag(tag)).toEqual({ head, finish: "", tone });
	});
});
