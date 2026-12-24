import { expect, test } from "bun:test";
import { TRPCClientError } from "@trpc/client";
import { hasHostAnswered } from "./hasHostAnswered";

const listed = { status: "fulfilled", value: [] } as const;

function failed(code?: string): PromiseRejectedResult {
	return {
		status: "rejected",
		reason: new TRPCClientError("failed", {
			result: code ? { error: { code: 0, message: "", data: { code } } } : null,
		}),
	};
}

test("both lists are an answer", () => {
	expect(hasHostAnswered([listed, listed])).toBe(true);
});

test("a list that never arrived is not an answer", () => {
	for (const code of [
		undefined,
		"SERVICE_UNAVAILABLE",
		"BAD_GATEWAY",
		"TIMEOUT",
	]) {
		expect(hasHostAnswered([listed, failed(code)])).toBe(false);
		expect(hasHostAnswered([failed(code), listed])).toBe(false);
	}
});

test("a list the host refuses is an answer, so the page stops waiting", () => {
	expect(hasHostAnswered([failed("INTERNAL_SERVER_ERROR"), listed])).toBe(true);
});
