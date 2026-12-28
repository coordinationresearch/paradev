import { afterAll, afterEach, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { useRecentSessionsStore } from "../recentSessions";
import { useRowPlacesStore } from "../rowPlaces";
import {
	enterClickedRow,
	PRIORITY_ROW_ATTRIBUTE,
	QUEUE_ROW_ATTRIBUTE,
	RECENT_ROW_ATTRIBUTE,
	rowPlaceOf,
	skipsActiveRowScroll,
} from ".";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
afterEach(() => {
	document.body.replaceChildren();
	useRowPlacesStore.setState({ places: [], openId: null, openedAt: 0 });
	useRecentSessionsStore.setState({ times: {} });
});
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

test("of a session's copies in Recent and Queue, only the first scrolls", () => {
	const { copy } = sidebar({ copyTop: -200, section: RECENT_ROW_ATTRIBUTE });
	const lane = document.createElement("div");
	lane.setAttribute(QUEUE_ROW_ATTRIBUTE, "a");
	const second = copy?.cloneNode() as HTMLElement;
	lane.append(second);
	copy?.parentElement?.after(lane);
	expect(skipsActiveRowScroll(copy, "a")).toBe(false);
	expect(skipsActiveRowScroll(second, "a")).toBe(true);
	copy?.setAttribute("inert", "");
	expect(skipsActiveRowScroll(second, "a")).toBe(false);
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

test("once a session is open, a row that joins another section scrolls nothing", () => {
	const { copy, row } = sidebar({
		copyTop: -200,
		rowTop: 400,
		section: RECENT_ROW_ATTRIBUTE,
	});
	row?.setAttribute("inert", "");
	useRowPlacesStore.getState().opened("a");
	expect(skipsActiveRowScroll(copy, "a")).toBe(false);
	useRowPlacesStore.setState({ openedAt: Date.now() - 5000 });
	expect(skipsActiveRowScroll(copy, "a")).toBe(true);
	useRowPlacesStore.getState().opened("b");
	useRowPlacesStore.getState().opened("a");
	expect(skipsActiveRowScroll(copy, "a")).toBe(false);
});

test("a reply sent right after opening a session scrolls nothing", () => {
	const { copy } = sidebar({ copyTop: -200, section: RECENT_ROW_ATTRIBUTE });
	const openedAt = Date.now();
	useRowPlacesStore.setState({ openId: "a", openedAt });
	useRecentSessionsStore.setState({ times: { a: openedAt - 1 } });
	expect(skipsActiveRowScroll(copy, "a")).toBe(false);
	useRecentSessionsStore.setState({ times: { a: openedAt + 1 } });
	expect(skipsActiveRowScroll(copy, "a")).toBe(true);
});

test("after a step in Queue, only the row in Queue scrolls", () => {
	const { copy, row } = sidebar({
		copyTop: 140,
		rowTop: 400,
		section: QUEUE_ROW_ATTRIBUTE,
	});
	useRowPlacesStore.getState().enter("queue", "a");
	expect(skipsActiveRowScroll(copy, "a")).toBe(false);
	expect(skipsActiveRowScroll(row, "a")).toBe(true);
});

test("a click says which of a session's rows the user is on", () => {
	const { copy, row } = sidebar({
		copyTop: 20,
		rowTop: 400,
		section: QUEUE_ROW_ATTRIBUTE,
	});
	const plain = {
		type: "click",
		metaKey: false,
		ctrlKey: false,
		shiftKey: false,
	};
	enterClickedRow({ ...plain, target: copy });
	expect(useRowPlacesStore.getState().places[0]?.section).toBe("queue");
	enterClickedRow({ ...plain, target: row, shiftKey: true });
	expect(useRowPlacesStore.getState().places[0]?.section).toBe("queue");
	const archive = document.createElement("button");
	row?.append(archive);
	enterClickedRow({ ...plain, target: archive });
	expect(useRowPlacesStore.getState().places[0]?.section).toBe("queue");
	enterClickedRow({ ...plain, target: row });
	expect(useRowPlacesStore.getState().places[0]?.section).toBe("lanes");
});

test("a button or menu on a row counts only for the session that is open", () => {
	const { copy, row } = sidebar({
		copyTop: 20,
		rowTop: 400,
		section: QUEUE_ROW_ATTRIBUTE,
	});
	const plain = { metaKey: false, ctrlKey: false, shiftKey: false };
	const section = () => useRowPlacesStore.getState().places[0]?.section;
	const archive = document.createElement("button");
	copy?.append(archive);
	const onCopy = [
		{ ...plain, type: "click", target: archive },
		{ ...plain, type: "contextmenu", target: copy },
	];
	for (const event of onCopy) {
		enterClickedRow(event);
		expect(section()).toBeUndefined();
	}
	useRowPlacesStore.getState().opened("a");
	for (const event of onCopy) {
		enterClickedRow({ ...plain, type: "contextmenu", target: row });
		expect(section()).toBe("lanes");
		enterClickedRow(event);
		expect(section()).toBe("queue");
	}
});

test("⌘-click opens a copy, so it counts there", () => {
	const { copy, row } = sidebar({
		copyTop: 20,
		rowTop: 400,
		section: QUEUE_ROW_ATTRIBUTE,
	});
	const event = {
		type: "click",
		metaKey: true,
		ctrlKey: false,
		shiftKey: false,
	};
	enterClickedRow({ ...event, target: row });
	expect(useRowPlacesStore.getState().places).toEqual([]);
	enterClickedRow({ ...event, target: copy });
	expect(useRowPlacesStore.getState().places[0]?.section).toBe("queue");
});

test("a session opened from elsewhere is where its first row in view is", () => {
	sidebar({ copyTop: 20, rowTop: 60, section: QUEUE_ROW_ATTRIBUTE });
	expect(rowPlaceOf("a")?.section).toBe("queue");
	document.body.replaceChildren();
	sidebar({ copyTop: -200, rowTop: 60, section: QUEUE_ROW_ATTRIBUTE });
	expect(rowPlaceOf("a")?.section).toBe("lanes");
	expect(rowPlaceOf("b")).toBeNull();
});
