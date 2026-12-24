import { expect, test } from "bun:test";
import { copiesToDrop } from "./copiesToDrop";

const KEY = ["host-service", "workspaces", "list", "org", "mac"];
const event = (
	data: unknown,
	{ key = KEY, action = {} as { type?: string; manual?: boolean } } = {},
) => ({
	type: "updated",
	query: { queryKey: key, state: { data } },
	action: { type: "success", ...action },
});
const rows = [
	{ id: "open", archivedAt: null },
	{ id: "put-away", archivedAt: 5 },
];

test("the host's own list says what is archived and what is still there", () => {
	expect(copiesToDrop(event(rows))).toEqual({
		hostId: "mac",
		archived: ["put-away"],
		present: ["open"],
	});
	expect(copiesToDrop(event([]))?.present).toEqual([]);
});

test("a write by this window drops only what it archived", () => {
	const action = { manual: true };
	expect(copiesToDrop(event(rows, { action }))).toEqual({
		hostId: "mac",
		archived: ["put-away"],
		present: null,
	});
	expect(copiesToDrop(event([], { action }))).toBeNull();
});

test("a failed request and other lists drop nothing", () => {
	expect(copiesToDrop(event(rows, { action: { type: "error" } }))).toBeNull();
	expect(copiesToDrop(event(undefined))).toBeNull();
	const key = ["host-service", "workspaces", "archived", "org", "mac"];
	expect(copiesToDrop(event(rows, { key }))).toBeNull();
});
