import { beforeEach, expect, test } from "bun:test";
import { withLocalHostService } from "../../lib/host/test-helpers";
import endRun from "./end/command";
import startRun from "./start/command";
import updateRun from "./update/command";

let calls: Array<[string, Record<string, unknown>]> = [];
const record =
	(name: string, result: unknown) => (input: Record<string, unknown>) => {
		calls.push([name, JSON.parse(JSON.stringify(input))]);
		return result;
	};

withLocalHostService("org-1", {
	"fleetLineage.registerRun": record("register", { id: "slice-1" }),
	"fleetLineage.updateRun": record("update", { ended: false }),
	"fleetLineage.endRun": record("end", { ended: true }),
});
beforeEach(() => {
	calls = [];
});

const ctx = { config: { organizationId: "org-1" }, bearer: "bearer" } as never;

test("a tool registers a run, keeps it alive by its ID, and ends it", async () => {
	const started = await startRun.run({
		ctx,
		args: { title: "Slice 1" } as never,
		options: { engine: "codex", link: "https://example.com/1" } as never,
		signal: new AbortController().signal,
	});
	expect(started).toMatchObject({
		data: { id: "slice-1" },
		message: "slice-1",
	});
	const args = { id: "slice-1" } as never;
	const signal = new AbortController().signal;
	await updateRun.run({ ctx, args, options: {} as never, signal });
	await endRun.run({ ctx, args, options: { failed: true } as never, signal });

	expect(calls).toEqual([
		[
			"register",
			{ title: "Slice 1", engine: "codex", link: "https://example.com/1" },
		],
		["update", { id: "slice-1" }],
		["end", { id: "slice-1", status: "failed" }],
	]);
});
