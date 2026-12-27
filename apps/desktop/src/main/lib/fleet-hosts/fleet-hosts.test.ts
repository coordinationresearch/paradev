import { describe, expect, test } from "bun:test";
import { parseFleetHosts, readFleetHosts } from "./fleet-hosts";

describe("parseFleetHosts", () => {
	test("keys each Mac by its host id, under its label", () => {
		const json = JSON.stringify({
			A: { label: "Laptop", host_id: "a1", symbol: "macbook", ssh: "lap" },
			B: { name: "Studio", host_id: "b2" },
			C: { host_id: "c3", symbol: 4 },
		});
		expect(parseFleetHosts(json)).toEqual({
			a1: { name: "Laptop", symbol: "macbook", ssh: "lap" },
			b2: { name: "Studio", symbol: null, ssh: null },
			c3: { name: "C", symbol: null, ssh: null },
		});
	});

	test("a shown name is the one drawn", () => {
		const json = '{"A": {"shown": "Laptop", "label": "Max1", "host_id": "a1"}}';
		expect(parseFleetHosts(json).a1?.name).toBe("Laptop");
	});

	test("leaves out entries with no host id", () => {
		expect(parseFleetHosts('{"A": {"label": "Laptop"}, "B": 1}')).toEqual({});
		expect(parseFleetHosts("null")).toEqual({});
	});
});

describe("readFleetHosts", () => {
	test("a missing list is an empty one", async () => {
		expect(await readFleetHosts("/nonexistent/hosts.json")).toEqual({});
	});
});
