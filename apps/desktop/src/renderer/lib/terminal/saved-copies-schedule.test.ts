import { expect, test } from "bun:test";
import {
	saveAll,
	saveAllNow,
	saveOne,
	saveShown,
	type UnsavedTerminal,
} from "./saved-copies-schedule";

const NOW = 1_000_000;

function setUp(list: Record<string, Partial<UnsavedTerminal>>) {
	const saved: string[] = [];
	const unsaved = Object.entries(list).map(([id, over]) => ({
		isShown: false,
		isChanged: true,
		isIdle: true,
		savedAt: 0,
		typedAt: Number.NEGATIVE_INFINITY,
		usedAt: 0,
		save: () => {
			saved.push(id);
		},
		saveOnceParsed: async () => {
			saved.push(id);
		},
		...over,
	}));
	return { saved, unsaved };
}

test("a tick saves the one terminal that waited longest", () => {
	const { saved, unsaved } = setUp({
		recent: { savedAt: NOW - 59_000 },
		later: { savedAt: NOW - 61_000 },
		first: { savedAt: NOW - 90_000 },
		busy: { savedAt: 0, isIdle: false },
		same: { savedAt: 0, isChanged: false },
	});
	saveOne(unsaved, NOW);
	expect(saved).toEqual(["first"]);
});

test("nothing is saved while the user types, in any pane", () => {
	const { saved, unsaved } = setUp({ a: {}, b: { typedAt: NOW - 1_900 } });
	saveOne(unsaved, NOW);
	expect(saved).toEqual([]);
	saveOne(unsaved, NOW + 200);
	expect(saved).toHaveLength(1);
});

test("leaving the window saves what is on screen", () => {
	const { saved, unsaved } = setUp({
		hidden: {},
		changed: { isShown: true, savedAt: NOW - 1_000 },
		aged: { isShown: true, isChanged: false, savedAt: NOW - 61_000 },
		fresh: { isShown: true, isChanged: false, savedAt: NOW - 1_000 },
	});
	saveShown(unsaved, NOW);
	expect(saved).toEqual(["changed", "aged"]);
});

test("closing saves shown panes first, then the latest used, until time is up", () => {
	const { saved, unsaved } = setUp({
		old: { usedAt: 1 },
		newer: { usedAt: 2 },
		shown: { isShown: true },
	});
	let time = 0;
	const clock = () => {
		time += 100;
		return time;
	};
	saveAllNow(unsaved, clock);
	expect(saved).toEqual(["shown", "newer"]);
});

test("a busy pane at quit doesn't cost the idle ones their save", async () => {
	const { saved, unsaved } = setUp({
		stuck: {
			isShown: true,
			isIdle: false,
			saveOnceParsed: () => new Promise(() => {}),
		},
		broken: {
			isIdle: false,
			usedAt: 9,
			saveOnceParsed: () => Promise.reject(new Error("full")),
		},
		busy: { isIdle: false, usedAt: 8 },
		old: { usedAt: 1 },
		newer: { usedAt: 2 },
	});
	await saveAll(
		unsaved,
		() => 0,
		async () => {},
	);
	expect(saved).toEqual(["newer", "old", "busy"]);
});

test("a window closing mid-output leaves that pane's last copy alone", () => {
	const { saved, unsaved } = setUp({
		busy: { isShown: true, isIdle: false },
		idle: {},
	});
	saveAllNow(unsaved, () => 0);
	expect(saved).toEqual(["idle"]);
});
