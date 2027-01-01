import { describe, expect, test } from "bun:test";
import { createWorkspaceStore } from "@superset/panes";
import { firstLetter, lonePaneId, splitFace } from "./sessionHead";

const SETUP = "Workspace Setup";

/** Tabs by title, each with one pane named after it. */
function layout(titles: string[], active: string) {
	const store = createWorkspaceStore<null>();
	for (const title of titles)
		store.getState().addTab({
			id: title,
			titleOverride: title,
			panes: [{ id: `${title} pane`, kind: "terminal", data: null }],
		});
	store.getState().setActiveTab(active);
	return store;
}

describe("lonePaneId", () => {
	test.each([
		["one tab", ["CC"], "CC", "CC pane"],
		["the setup tab behind", ["CC", SETUP], "CC", "CC pane"],
		["the setup tab first, behind", [SETUP, "CC"], "CC", "CC pane"],
		["the setup tab in front", ["CC", SETUP], SETUP, null],
		["only the setup tab", [SETUP], SETUP, `${SETUP} pane`],
		["a second session", ["CC", "Codex"], "CC", null],
		["a second session and setup", ["CC", "Codex", SETUP], "CC", null],
	])("%s", (_, titles, active, paneId) => {
		expect(lonePaneId(layout(titles, active).getState(), SETUP)).toBe(paneId);
	});

	test("a setup tab split to hold a second session", () => {
		const store = layout(["CC", SETUP], "CC");
		store.getState().splitPane({
			tabId: SETUP,
			paneId: `${SETUP} pane`,
			position: "right",
			newPane: { kind: "terminal", data: null },
		});
		store.getState().setActiveTab("CC");
		expect(store.getState().getTab(SETUP)?.layout.type).toBe("split");
		expect(lonePaneId(store.getState(), SETUP)).toBeNull();
	});
});

describe("splitFace", () => {
	test.each([
		["🧭 Top bar specs", "🧭", "Top bar specs"],
		["🎛️ Mixer", "🎛️", "Mixer"],
		["👩‍💻 Pairing", "👩‍💻", "Pairing"],
		["🇫🇷 Paris trip", "🇫🇷", "Paris trip"],
		["🧭", "🧭", ""],
	])("%s", (own, face, rest) => {
		expect(splitFace(own)).toEqual({ face, rest });
	});

	test("a name with no emoji has no face", () => {
		expect(splitFace("𠮷田の作業").face).toBeNull();
		expect(splitFace("Status check")).toEqual({
			face: null,
			rest: "Status check",
		});
		expect(splitFace("")).toEqual({ face: null, rest: "" });
	});

	test("its first letter stays whole", () => {
		expect(firstLetter("𠮷田の作業")).toBe("𠮷");
		expect(firstLetter("")).toBe("");
	});
});
