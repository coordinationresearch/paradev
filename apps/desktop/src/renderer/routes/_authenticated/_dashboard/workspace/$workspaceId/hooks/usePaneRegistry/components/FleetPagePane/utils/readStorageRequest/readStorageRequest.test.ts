import { describe, expect, test } from "bun:test";
import { FLEET_PAGE_STORAGE_CHANNEL } from "shared/types/fleet-pages";
import { readStorageRequest } from "./readStorageRequest";

const base = { channel: FLEET_PAGE_STORAGE_CHANNEL, v: 1, id: 3 };
const setTo = (value: unknown) =>
	readStorageRequest({ ...base, op: "set", key: "ship", value });
const refused = (code: string, key?: string) =>
	({ id: 3, op: "refused", code, ...(key && { key }) }) as never;

test("the four calls", () => {
	expect(readStorageRequest({ ...base, op: "ready" })).toEqual({
		id: 3,
		op: "ready",
	});
	expect(readStorageRequest({ ...base, op: "all" })).toEqual({
		id: 3,
		op: "all",
	});
	expect(setTo({ a: [1, null] })).toEqual({
		id: 3,
		op: "save",
		key: "ship",
		json: '{"a":[1,null]}',
	});
	expect(readStorageRequest({ ...base, op: "remove", key: "ship" })).toEqual({
		id: 3,
		op: "save",
		key: "ship",
		json: null,
	});
});

test("nothing else is heard, whatever it asks for", () => {
	for (const forged of [
		{ ...base, op: "send" },
		{ ...base, op: "state-send", values: { ship: true } },
		{ ...base, op: "approve" },
		{ ...base, type: "changed" },
		{ ...base, op: "ready", v: 2 },
		{ ...base, op: "ready", id: "3" },
		{ ...base, op: "ready", id: 1.5 },
		{ ...base, op: "ready", channel: "fleet-page" },
		null,
	]) {
		expect(readStorageRequest(forged)).toBeNull();
	}
});

describe("a value that can't be saved is refused", () => {
	const nested = (depth: number) => {
		let value: unknown = 1;
		for (let i = 0; i < depth; i++) value = [value];
		return value;
	};
	const loop: Record<string, unknown> = {};
	loop.self = loop;

	test.each([
		["nothing", undefined, "invalid"],
		["a loop", loop, "invalid"],
		["a bigint", 1n, "invalid"],
		["half a character", { a: "\ud800" }, "invalid"],
		["half a character in a name", { "\udc00": 1 }, "invalid"],
		["nested too deep for the service to read", nested(2_000), "invalid"],
		["over 64 KB", "é".repeat(33_000), "quota_exceeded"],
	])("%s", (_, value, code) => {
		expect(setTo(value)).toEqual(refused(code, "ship"));
	});

	test("and so is a key", () => {
		for (const key of [undefined, "", 7, "k".repeat(129), "\ud800"]) {
			expect(readStorageRequest({ ...base, op: "set", key, value: 1 })).toEqual(
				refused("invalid"),
			);
		}
	});
});
