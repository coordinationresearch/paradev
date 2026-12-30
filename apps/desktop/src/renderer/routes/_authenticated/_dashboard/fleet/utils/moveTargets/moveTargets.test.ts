import { describe, expect, test } from "bun:test";
import { moveTargets } from "./moveTargets";

const HOSTS = {
	p: { name: "Laptop", key: "Laptop", takes: "daily" as const },
	s: { name: "Studio32", key: "Studio32", takes: "worker" as const },
	v: { name: "VStudio32", key: "VStudio32", takes: "rented" as const },
	m: { name: "Mac64", key: "Mac64", takes: "worker" as const },
	r: { name: "Pro16", key: "Server", takes: null },
};
const from = (hostId: string) =>
	moveTargets(HOSTS, hostId).map(({ name }) => name);

describe("moveTargets", () => {
	test("never the Mac it's on, nor one that takes no sessions", () => {
		expect(from("p")).toEqual(["Studio32", "VStudio32", "Mac64"]);
	});
	test("a rented Mac takes only the main Mac's, and sends none", () => {
		expect(from("s")).toEqual(["Laptop", "Mac64"]);
		expect(from("v")).toEqual([]);
	});
	test("a spare Mac still sends its own away", () => {
		expect(from("r")).toEqual(["Laptop", "Studio32", "Mac64"]);
	});
});
