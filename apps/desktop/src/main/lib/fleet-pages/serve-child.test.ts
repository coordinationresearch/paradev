import { afterEach, describe, expect, test } from "bun:test";
import { ServeChild, type ServeEnd } from "./serve-child";
import { useStandIn } from "./stand-in.test-support";

const LONG_MS = 25_000;

describe("ServeChild", () => {
	const standIn = useStandIn("serve");
	const children: ServeChild[] = [];
	const startChild = (startMs = LONG_MS) => {
		const ends: ServeEnd[] = [];
		const child = new ServeChild({
			command: standIn().command,
			instance: "live",
			env: {},
			startMs,
			onEnd: (_, why) => ends.push(why),
		});
		children.push(child);
		return { child, ends };
	};
	afterEach(() => {
		for (const child of children.splice(0)) child.kill();
	});

	test("matches answers to their asks in any order", async () => {
		const { child } = startChild();
		expect(await child.started).toBe(true);
		standIn().answerWith({ "wait status": 0.1 });
		const order: string[] = [];
		const slow = child.ask("status", {}, LONG_MS).finally(() => {
			order.push("status");
		});
		const quick = child.ask("list", {}, LONG_MS).finally(() => {
			order.push("list");
		});
		expect(await slow).toMatchObject({ ok: true, body: { service: {} } });
		expect(await quick).toMatchObject({ ok: true, body: { pages: [{}] } });
		expect(order).toEqual(["list", "status"]);
	});

	test("an ask with no answer ends the process, and the others are told", async () => {
		const { child, ends } = startChild();
		await child.started;
		standIn().answerWith({ "hangs status": true });
		const other = child.ask("status", {}, LONG_MS);
		expect(await child.ask("status", {}, 20)).toEqual({
			ok: false,
			code: "internal",
		});
		expect(await other).toBeNull();
		expect(ends).toEqual(["died"]);
		expect(await child.ask("list", {}, LONG_MS)).toBeNull();
	});

	test("a pull that takes too long ends nothing", async () => {
		const { child, ends } = startChild();
		await child.started;
		standIn().answerWith({ "hangs sync": true });
		expect(await child.ask("sync", {}, 20)).toEqual({
			ok: false,
			code: "internal",
		});
		expect(await child.ask("status", {}, LONG_MS)).toMatchObject({ ok: true });
		expect(ends).toEqual([]);
	});

	test("one that never says hello is ended", async () => {
		const { child, ends } = startChild(1);
		expect(await child.started).toBe(false);
		expect(ends).toEqual(["died"]);
	});

	test("one that speaks another version isn't used", async () => {
		standIn().answerWith({ hello: { contract: 1, ok: true, serve: 2 } });
		const { child, ends } = startChild();
		expect(await child.started).toBe(false);
		expect(ends).toEqual(["unsupported"]);
	});
});
