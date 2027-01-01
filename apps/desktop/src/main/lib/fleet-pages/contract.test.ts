import { describe, expect, test } from "bun:test";
import {
	pageAddress,
	readAnswer,
	readHello,
	readServed,
	readView,
} from "./contract";
import { frameAncestor } from "./fleet-pages";
import { OTHER_PAGE, PAGE, receipt, versionUrl } from "./stand-in.test-support";

describe("contract", () => {
	test("reads only an address of this Mac's reader", () => {
		expect(pageAddress(versionUrl(3))?.version).toBe("versions/3");
		for (const url of [
			"https://127.0.0.1:49152/versions/1/~a/",
			"http://localhost:49152/versions/1/~a/",
			"http://127.0.0.1.example.com:80/versions/1/~a/",
			"http://127.0.0.1:49152/versions/0/~a/",
			"http://127.0.0.1:49152/versions/1/",
		]) {
			expect(pageAddress(url)).toBeNull();
		}
	});

	test("a receipt must match its own address", () => {
		const asked = { page: PAGE, revision: 1 };
		expect(readView(receipt({}), asked)?.url).toBe(versionUrl(1));
		for (const view of [
			{ page: OTHER_PAGE },
			{ url: versionUrl(2) },
			{ url: `${versionUrl(1)}?next=1` },
			{ url: "https://example.com/versions/1/~a/" },
			{ state: "queued" },
		]) {
			expect(readView(receipt(view), asked)).toBeNull();
		}
	});

	test("another contract, or no JSON, is a failure", () => {
		const internal = { ok: false as const, code: "internal" };
		expect(readAnswer("not json")).toEqual(internal);
		expect(readAnswer('{"contract":2,"ok":true}')).toEqual(internal);
	});

	test("only the app's file or dev server may frame a page", () => {
		expect(frameAncestor("file:///a/index.html#/")).toBe("file:");
		expect(frameAncestor("http://localhost:5173/#/")).toBe(
			"http://localhost:5173",
		);
		expect(frameAncestor("https://example.com/")).toBeNull();
		expect(frameAncestor("")).toBeNull();
	});

	test("only this version's hello is one, and only a refusal is worth another start", () => {
		expect(readHello('{"contract":1,"ok":true,"serve":1}')).toBe("ready");
		expect(readHello('{"contract":1,"ok":true,"serve":2}')).toBe("unsupported");
		expect(readHello('{"contract":2,"ok":true,"serve":1}')).toBe("unsupported");
		expect(readHello("not json")).toBe("unsupported");
		expect(readHello('{"contract":1,"ok":false,"error":{"code":"busy"}}')).toBe(
			"died",
		);
	});

	test("a served line names what it answers, and keeps none of a refusal's words", () => {
		expect(
			readServed(
				'{"id":7,"contract":1,"ok":false,"error":{"code":"corrupt","message":"/Users/me/secret"}}',
			),
		).toEqual({ id: 7, answer: { ok: false, code: "corrupt" } });
		expect(readServed('{"contract":1,"ok":true}')).toBeNull();
		expect(readServed("not json")).toBeNull();
	});
});
