import { describe, expect, test } from "bun:test";
import { PINNED_TAG, planPriority, priorityState } from "./priority";

describe("priorityState", () => {
	test("reads the mark from the name and the pin from the folder", () => {
		expect(
			priorityState({ name: "🚨 👀 🐦 Launch post", tags: [PINNED_TAG] }),
		).toEqual({ mark: "urgent", pinned: true });
		expect(priorityState({ name: "🚨 Alarm fix", tags: ["✋ quick"] })).toEqual(
			{ mark: null, pinned: false },
		);
		expect(priorityState({ name: "🐦 Launch post" })).toEqual({
			mark: null,
			pinned: false,
		});
	});
});

describe("planPriority", () => {
	test("urgent on a filed row marks it and shows it pinned with its stage", () => {
		const plan = planPriority(
			{ name: "🐦 Launch post ⏳ 40m", tags: ["👀 review"] },
			"urgent",
		);
		expect(plan.level).toBe("urgent");
		expect(plan.folder).toBeUndefined();
		expect(plan.shown).toEqual({
			name: "🚨 👀 🐦 Launch post ⏳ 40m",
			tags: [PINNED_TAG],
		});
	});

	test("a row in a folder of the user's own keeps that folder", () => {
		const plan = planPriority(
			{ name: "👀 🐦 Launch post", tags: ["launch"] },
			"high",
		);
		expect(plan.shown).toEqual({
			name: "⭐ 👀 🐦 Launch post",
			tags: ["launch"],
		});
	});

	test("high on an urgent row swaps the mark, wherever it was typed", () => {
		for (const name of ["🚨 👀 🐦 Post", "👀 🚨 🐦 Post"]) {
			const plan = planPriority({ name, tags: [PINNED_TAG] }, "high");
			expect(plan.level).toBe("high");
			expect(plan.shown.name).toBe("⭐ 👀 🐦 Post");
		}
	});

	test("the same mark again clears it and keeps the pin", () => {
		const plan = planPriority(
			{ name: "🚨 👀 🐦 Post", tags: [PINNED_TAG] },
			"urgent",
		);
		expect(plan.level).toBe("normal");
		expect(plan.folder).toBeUndefined();
		expect(plan.shown).toEqual({ name: "👀 🐦 Post", tags: [PINNED_TAG] });
	});

	test("pinning keeps the stage as an icon and sets no mark", () => {
		const plan = planPriority(
			{ name: "🐦 Post", tags: ["✋ quick"] },
			"pinned",
		);
		expect(plan.level).toBeUndefined();
		expect(plan.folder).toBe(PINNED_TAG);
		expect(plan.shown.name).toBe("✋ 🐦 Post");
	});

	test("unpinning a marked row clears the mark and files it by its stage", () => {
		const plan = planPriority(
			{ name: "⭐ 👀 🐦 Post", tags: [PINNED_TAG] },
			"pinned",
		);
		expect(plan.level).toBe("normal");
		expect(plan.folder).toBe("👀 review");
		expect(plan.shown).toEqual({ name: "🐦 Post", tags: ["👀 review"] });
	});

	test("unpinning a row with no stage leaves filing to the hook", () => {
		const plan = planPriority(
			{ name: "🐦 Post", tags: [PINNED_TAG] },
			"pinned",
		);
		expect(plan.folder).toBeNull();
		expect(plan.shown.tags).toEqual([]);
	});
});
