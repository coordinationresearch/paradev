import { describe, expect, test } from "bun:test";
import {
	forgetLookedAt,
	LOOKED_AT_PREFIX,
	shareLookedAt,
} from "./sharedLookedAt";

function memoryStorage() {
	const map = new Map<string, string>();
	return {
		map,
		get length() {
			return map.size;
		},
		key: (i: number) => [...map.keys()][i] ?? null,
		getItem: (k: string) => map.get(k) ?? null,
		setItem: (k: string, v: string) => {
			map.set(k, v);
		},
		removeItem: (k: string) => {
			map.delete(k);
		},
	};
}

describe("shareLookedAt", () => {
	test("a window without focus keeps the pane the focused window shows", () => {
		const storage = memoryStorage();
		shareLookedAt({ storage, windowKey: "a", own: new Set(["p1"]), now: 0 });
		const seen = shareLookedAt({
			storage,
			windowKey: "b",
			own: new Set(),
			now: 10_000,
		});
		expect([...seen]).toEqual(["p1"]);
	});

	test("a set older than 30 s no longer counts, and a long-gone window's key goes", () => {
		const storage = memoryStorage();
		shareLookedAt({ storage, windowKey: "a", own: new Set(["p1"]), now: 0 });
		expect(
			shareLookedAt({ storage, windowKey: "b", own: new Set(), now: 31_000 })
				.size,
		).toBe(0);
		expect(storage.map.has(`${LOOKED_AT_PREFIX}a`)).toBe(true);
		shareLookedAt({ storage, windowKey: "b", own: new Set(), now: 700_000 });
		expect(storage.map.has(`${LOOKED_AT_PREFIX}a`)).toBe(false);
	});

	test("bad entries are dropped and other keys are left alone", () => {
		const storage = memoryStorage();
		storage.setItem(`${LOOKED_AT_PREFIX}x`, "not json");
		storage.setItem("other", "kept");
		const seen = shareLookedAt({
			storage,
			windowKey: "b",
			own: new Set(["p2"]),
			now: 0,
		});
		expect([...seen]).toEqual(["p2"]);
		expect(storage.map.has(`${LOOKED_AT_PREFIX}x`)).toBe(false);
		expect(storage.map.get("other")).toBe("kept");
	});

	test("storage that throws leaves this window's own set", () => {
		const storage = {
			...memoryStorage(),
			setItem: () => {
				throw new Error("quota");
			},
		};
		const seen = shareLookedAt({
			storage,
			windowKey: "a",
			own: new Set(["p"]),
			now: 0,
		});
		expect([...seen]).toEqual(["p"]);
		forgetLookedAt(storage, "a");
	});

	test("a closing window removes its key", () => {
		const storage = memoryStorage();
		shareLookedAt({ storage, windowKey: "a", own: new Set(["p"]), now: 0 });
		forgetLookedAt(storage, "a");
		expect(storage.map.size).toBe(0);
	});
});
