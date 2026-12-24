import { afterAll, afterEach, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import {
	PRIORITY_ROW_ATTRIBUTE,
	RECENT_ROW_ATTRIBUTE,
	skipsActiveRowScroll,
} from ".";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
afterEach(() => document.body.replaceChildren());
afterAll(async () => {
	if (!alreadyRegistered) await GlobalRegistrator.unregister();
});

/** A sidebar 100px tall with a row in Priority or Recent, in its project, or in both. */
function sidebar({
	copyTop,
	rowTop,
	section = PRIORITY_ROW_ATTRIBUTE,
}: {
	copyTop?: number;
	rowTop?: number;
	section?: string;
}) {
	const scroller = document.createElement("div");
	scroller.style.overflowY = "auto";
	document.body.append(scroller);
	const place = (element: Element, top: number, height: number) => {
		element.getBoundingClientRect = () => new DOMRect(0, top, 100, height);
	};
	place(scroller, 0, 100);
	const add = (parent: Element, top: number) => {
		const row = document.createElement("div");
		row.dataset.fleetRow = "a";
		place(row, top, 28);
		parent.append(row);
		return row;
	};
	const lane = document.createElement("div");
	lane.setAttribute(section, "a");
	scroller.append(lane);
	return {
		copy: copyTop === undefined ? null : add(lane, copyTop),
		row: rowTop === undefined ? null : add(scroller, rowTop),
	};
}

test("neither row scrolls while the copy in Priority is in view", () => {
	const { copy, row } = sidebar({ copyTop: 20, rowTop: 400 });
	expect(skipsActiveRowScroll(copy, "a")).toBe(true);
	expect(skipsActiveRowScroll(row, "a")).toBe(true);
});

test("a copy in Recent counts as one in Priority does", () => {
	const { copy, row } = sidebar({
		copyTop: 20,
		rowTop: 400,
		section: RECENT_ROW_ATTRIBUTE,
	});
	expect(skipsActiveRowScroll(copy, "a")).toBe(true);
	expect(skipsActiveRowScroll(row, "a")).toBe(true);
});

test("a copy half off the edge, which the user can still click, counts as in view", () => {
	const { row } = sidebar({ copyTop: -14, rowTop: 400 });
	expect(skipsActiveRowScroll(row, "a")).toBe(true);
});

test("only the session's own row scrolls once the copy is out of view", () => {
	const { copy, row } = sidebar({ copyTop: -200, rowTop: 400 });
	expect(skipsActiveRowScroll(copy, "a")).toBe(true);
	expect(skipsActiveRowScroll(row, "a")).toBe(false);
});

test("the copy scrolls when the session's own row is folded away", () => {
	const { copy } = sidebar({ copyTop: -200 });
	expect(skipsActiveRowScroll(copy, "a")).toBe(false);
});

test("a row in a folded folder leaves the scroll to its copy", () => {
	const { copy, row } = sidebar({ copyTop: -200, rowTop: 400 });
	row?.setAttribute("inert", "");
	expect(skipsActiveRowScroll(copy, "a")).toBe(false);
	expect(skipsActiveRowScroll(row, "a")).toBe(true);
});

test("a session with no copy scrolls as before", () => {
	const { row } = sidebar({ rowTop: 400 });
	expect(skipsActiveRowScroll(row, "a")).toBe(false);
});
