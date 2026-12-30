import { beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { FleetPages } from "./fleet-pages";
import {
	PAGE,
	refusal,
	saved,
	useStandIn,
	WORKSPACE,
} from "./stand-in.test-support";

const owner = { id: 7, url: "file:///a/index.html#/", frames: () => [] };
const change = "c";
const send = "s";
const sent = { contract: 1, ok: true, delivered: true, saved: false };

const openIn = async (pages: FleetPages) => {
	const opened = await pages.open(owner, {
		workspaceId: WORKSPACE,
		page: PAGE,
		paneId: "pane-1",
	});
	if (!opened.ok) throw new Error(opened.code);
	return opened.value.view;
};

describe("a page that can save values", () => {
	const standIn = useStandIn("serve");
	const sentPath = () => join(standIn().dir, "sends.json");
	let pages: FleetPages;
	let viewId: string;
	beforeEach(async () => {
		standIn().answerWith({ scripts: true, state: saved({ ship: true }) });
		pages = standIn().pages({ sentPath: sentPath() });
		const view = await openIn(pages);
		expect(view.scripts).toBe(true);
		viewId = view.id;
	});
	const changes = async (from = pages, id = viewId) => {
		const read = await from.choices(owner.id, id);
		if (!read.ok) throw new Error(read.code);
		return read.value.changes;
	};

	test("asks for its scripts, and only in the view it was given", async () => {
		expect(standIn().served("open")[0]?.scripts).toBe(1);
		expect(await pages.choices(8, viewId)).toEqual({
			ok: false,
			code: "unavailable",
		});
		expect(standIn().served("state")).toEqual([]);
	});

	test("writes and removes a value", async () => {
		standIn().answerWith({
			"state-set": { contract: 1, ok: true, entry: null, unsent: 0 },
		});
		const input = { viewId, change, key: "ship" };
		const ok = { ok: true, value: null } as const;
		expect(
			await pages.saveChoice(owner.id, { ...input, json: '{"a":[1]}' }),
		).toEqual(ok);
		expect(await pages.saveChoice(owner.id, { ...input, json: null })).toEqual(
			ok,
		);
		const [set, remove] = standIn().served("state-set");
		expect(set).toMatchObject({ key: "ship", value: { a: [1] } });
		expect(remove).toMatchObject({ key: "ship", remove: true });
		expect(remove).not.toHaveProperty("value");
	});

	test("what the user sent isn't a change again, even after a restart", async () => {
		expect(await changes()).toEqual([{ key: "ship", json: "true" }]);
		standIn().answerWith({ "state-send": sent });
		const list = [{ key: "ship", json: "true" }];
		expect(
			await pages.sendChoices(owner.id, { viewId, send, changes: list }),
		).toEqual({ ok: true, value: { delivered: true } });
		expect(standIn().served("state-send")[0]?.values).toEqual({ ship: true });
		expect(await changes()).toEqual([]);

		const next = standIn().pages({ sentPath: sentPath() });
		const { id } = await openIn(next);
		expect(await changes(next, id)).toEqual([]);
		standIn().answerWith({ state: saved({ ship: false }) });
		expect(await changes(next, id)).toEqual([{ key: "ship", json: "false" }]);
		standIn().answerWith({ state: saved({}) });
		expect(await changes(next, id)).toEqual([{ key: "ship", json: null }]);
	});

	test("the file of what the user sent holds none of it", async () => {
		standIn().answerWith({ "state-send": sent });
		const list = [{ key: "note", json: '"Invented secret"' }];
		await pages.sendChoices(owner.id, { viewId, send, changes: list });
		expect(readFileSync(sentPath(), "utf8")).not.toContain("secret");
	});

	test("a Send that fails leaves the changes", async () => {
		standIn().answerWith({ "state-send": refusal("quota_exceeded") });
		const list = await changes();
		expect(
			await pages.sendChoices(owner.id, { viewId, send, changes: list }),
		).toEqual({ ok: false, code: "quota_exceeded" });
		expect(await changes()).toEqual(list);
	});

	test("a slow answer doesn't end the process that serves every page", async () => {
		const slow = standIn().pages({ timeoutMs: 1_000 });
		const { id } = await openIn(slow);
		standIn().answerWith({ "hangs state": true });
		expect(await slow.choices(owner.id, id)).toEqual({
			ok: false,
			code: "unavailable",
		});
		standIn().answerWith({ "hangs state": undefined });
		expect(await changes(slow, id)).toHaveLength(1);
	});
});

describe("a service from before pages had scripts", () => {
	const standIn = useStandIn("serve");
	const old = useStandIn("calls");

	test("opens its pages as it did, and they save nothing", async () => {
		const pages = standIn().pages();
		const view = await openIn(pages);
		expect(view.scripts).toBe(false);
		expect((await pages.choices(owner.id, view.id)).ok).toBe(false);
		expect(standIn().served("state")).toEqual([]);
	});

	test("nor does a page served by a command of its own", async () => {
		const view = await openIn(old().pages());
		expect(view.scripts).toBe(false);
	});
});
