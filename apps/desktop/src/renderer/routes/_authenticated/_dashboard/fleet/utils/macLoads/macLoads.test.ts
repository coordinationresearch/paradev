import { describe, expect, test } from "bun:test";
import type { FleetLoad, LoadLevel } from "main/lib/fleet-loads";
import { macLook, useMacLoadsStore } from "./macLoads";

const load = (level: LoadLevel, perCore: number): FleetLoad => ({
	hostId: "m",
	level,
	perCore,
});

describe("macLook", () => {
	const look = (online: boolean | null, reading: FleetLoad | null) =>
		macLook({ name: "Mac64", online, load: reading });

	test("colors a Mac that answers by its load", () => {
		expect(look(true, load("ok", 1)).className).toContain("muted-foreground");
		expect(look(true, load("busy", 2.4)).className).toContain("amber");
		expect(look(true, load("overloaded", 5.1))).toEqual({
			title: "Mac64, overloaded, load 5.1 per core",
			className: "text-red-500 opacity-90",
		});
	});

	test("an unknown load doesn't look healthy", () => {
		expect(look(true, null).title).toBe("Mac64, load not known");
		expect(look(true, null).unknown).toBe(true);
		expect(look(true, load("ok", 1)).unknown).toBeUndefined();
	});

	test("only a Mac that is gone for certain is red without a load", () => {
		const gone = { name: "Mac64", online: false, gone: true, load: null };
		expect(macLook(gone)).toEqual({
			title: "Mac64 is offline",
			className: "text-red-500 opacity-90",
		});
		expect(macLook({ ...gone, online: true }).title).toContain("load");
		expect(macLook({ ...gone, isAnswering: true })).toEqual({
			title: "Paradev is offline on Mac64",
			className: "text-red-500 opacity-90",
		});
	});

	test("the connection comes before the load", () => {
		const red = load("overloaded", 5.1);
		expect(look(false, red).title).toBe("Mac64, not answering");
		expect(look(null, red).title).toBe("Mac64, not known if it answers");
		expect(look(false, red).className).not.toContain("red");
		expect(look(null, red).className).not.toContain("red");
		expect(look(false, null).unknown).toBeUndefined();
	});
});

test("an unchanged Mac keeps its entry, so its rows don't redraw", () => {
	const { setLoads } = useMacLoadsStore.getState();
	const entry = (id: string) => useMacLoadsStore.getState().loads.get(id);
	setLoads([load("ok", 1), { ...load("ok", 1), hostId: "n" }]);
	const before = entry("m");
	setLoads([load("ok", 1), { ...load("busy", 2), hostId: "n" }]);
	expect(entry("m")).toBe(before);
	expect(entry("n")?.level).toBe("busy");
	setLoads([]);
	expect(entry("m")).toBeUndefined();
});
