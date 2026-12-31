import { beforeEach, describe, expect, test } from "bun:test";
import type { FleetPages } from "./fleet-pages";
import {
	PAGE,
	readiness,
	receipt,
	refusal,
	type StandIn,
	until,
	useStandIn,
	versionUrl,
	WORKSPACE,
} from "./stand-in.test-support";

const owner = { id: 7, url: "file:///a/index.html#/", frames: () => [] };
const ref = { workspaceId: WORKSPACE, page: PAGE };
const inPane = { ...ref, paneId: "pane-1" };

const openIn = async (pages: FleetPages, paneId = "pane-1") => {
	const opened = await pages.open(owner, { ...ref, paneId });
	if (!opened.ok) throw new Error(opened.code);
	return opened.value;
};
const isServing = async (pages: FleetPages, viewId: string) => {
	const read = await pages.read({ ...ref, viewId });
	return read.ok && read.serving;
};
const starts = (standIn: StandIn) =>
	standIn.commands().filter((args) => args[2] === "serve").length;
const isRunning = (pid: number) => {
	try {
		return process.kill(pid, 0);
	} catch {
		return false;
	}
};
const pidsOf = (standIn: StandIn, op: string) =>
	standIn.served(op).map(({ pid }) => pid);

describe("one process that stays up", () => {
	const standIn = useStandIn("serve");
	let pages: FleetPages;
	beforeEach(() => {
		pages = standIn().pages();
	});

	test("starts with the app, and one ask opens a page", async () => {
		pages.start();
		await until(() => starts(standIn()) === 1);
		expect((await openIn(pages)).isFast).toBe(true);
		expect(standIn().commands()).toEqual([["--instance", "live", "serve"]]);
		expect(standIn().served()).toHaveLength(1);
		expect(standIn().logged).toEqual([
			expect.stringMatching(/ opened by serve in \d+ ms \(ready .*, ask /),
		]);
	});

	test("doesn't start while the settings say off", () => {
		standIn().settings({ enabled: false });
		pages.start();
		expect(standIn().commands()).toEqual([]);
	});

	test("ends with the app", async () => {
		await openIn(pages);
		const [pid = 0] = pidsOf(standIn(), "open");
		pages.stopAll();
		await until(() => !isRunning(pid));
	});

	test("a closed pane's address is given back", async () => {
		await openIn(pages);
		pages.release(owner.id, inPane.paneId);
		await until(() => standIn().served("release").length === 1);
	});

	test("so is one that came too late, or for another version", async () => {
		standIn().answerWith({ "wait open 1": 0.1 });
		const first = pages.open(owner, { ...inPane, revision: 1 });
		const second = pages.open(owner, inPane);
		expect(await second).toMatchObject({ ok: true });
		expect(await first).toEqual({ ok: false, code: "superseded" });
		await until(() => standIn().served("release").length === 1);

		standIn().answerWith({ "open 2": receipt({}) });
		const other = await pages.open(owner, { ...inPane, paneId: "pane-2" });
		expect(other).toEqual({ ok: false, code: "mismatch" });
		await until(() => standIn().served("release").length === 2);
	});

	test("the service switched off gives every page back, and stays up to say on", async () => {
		const { view } = await openIn(pages);
		standIn().answerWith({ readiness: readiness({ enabled: false }) });
		expect(await pages.read({ ...ref, viewId: view.id })).toEqual({
			ok: false,
			code: "disabled",
			serving: false,
		});
		expect(await pages.open(owner, inPane)).toEqual({
			ok: false,
			code: "disabled",
		});
		await until(() => standIn().served("release").length === 2);
		standIn().answerWith({ readiness: readiness() });
		await openIn(pages);
		expect(starts(standIn())).toBe(1);
	});

	test("no more pages than one Mac can show", async () => {
		const panes = Array.from({ length: 25 }, (_, i) => `pane-${i}`);
		const opened = await Promise.all(
			panes.map((paneId) => pages.open(owner, { ...ref, paneId })),
		);
		expect(opened.filter(({ ok }) => ok)).toHaveLength(24);
		expect(opened.at(-1)).toEqual({ ok: false, code: "busy" });
		const next = { ...ref, paneId: "pane-0", revision: 1 };
		expect((await pages.open(owner, next)).ok).toBe(true);
	});
});

describe("a process that dies", () => {
	const standIn = useStandIn("serve");
	let pages: FleetPages;
	beforeEach(() => {
		pages = standIn().pages();
	});

	test("during an open: the per-call commands open the page", async () => {
		standIn().answerWith({ "dies open": true });
		const { view } = await openIn(pages);
		expect(view.url).toBe(versionUrl(2));
		expect(standIn().logged.at(-1)).toContain("opened by calls");
	});

	test("with a page up: it says so, starts again and opens it again", async () => {
		const { view } = await openIn(pages);
		const [pid = 0] = pidsOf(standIn(), "open");
		process.kill(pid, "SIGKILL");
		await until(() => starts(standIn()) === 2);
		expect(await isServing(pages, view.id)).toBe(false);
		const again = await openIn(pages);
		expect(again.isFast).toBe(true);
		expect(new Set(pidsOf(standIn(), "open")).size).toBe(2);
	});

	test("with a page up, and no look works after it: it still says so", async () => {
		const { view } = await openIn(pages);
		standIn().answerWith({ history: refusal("internal"), "dies hello": true });
		const [pid = 0] = pidsOf(standIn(), "open");
		const look = () => pages.read({ ...ref, viewId: view.id });
		expect(await look()).toMatchObject({ ok: false, serving: true });
		process.kill(pid, "SIGKILL");
		await until(() => starts(standIn()) === 3);
		expect(await look()).toMatchObject({ ok: false, serving: false });
	});

	test("again and again: the per-call commands until it stays up, then the page opens again with its buttons", async () => {
		standIn().answerWith({ "dies hello": true, scripts: true });
		pages.start();
		await until(() => starts(standIn()) === 4);
		const { view, isFast } = await openIn(pages);
		expect(isFast).toBe(false);
		expect(view.scripts).toBe(false);
		expect(await isServing(pages, view.id)).toBe(true);

		standIn().answerWith({ "dies hello": undefined });
		while (await isServing(pages, view.id)) await Bun.sleep(5);
		const again = await openIn(pages);
		expect(again.isFast).toBe(true);
		expect(again.view.scripts).toBe(true);
		expect(await isServing(pages, again.view.id)).toBe(true);
	});
});

describe("a deploy", () => {
	const old = useStandIn("calls");
	const standIn = useStandIn("serve");

	test("a service without `serve` is asked again only once its command changes", async () => {
		const pages = old().pages();
		expect((await openIn(pages)).isFast).toBe(false);
		old().addServe();
		await openIn(pages);
		expect(starts(old())).toBe(1);
		old().redeploy();
		expect((await openIn(pages)).isFast).toBe(true);
		expect(starts(old())).toBe(2);
	});

	test("an open that waited for a process replaced meanwhile goes to the new one", async () => {
		const pages = standIn().pages();
		standIn().answerWith({ "first hangs hello": true });
		pages.start();
		await until(() => standIn().isTaken("first hangs hello"));
		const waiting = openIn(pages);
		standIn().redeploy();
		await openIn(pages, "pane-2");
		await waiting;
		expect(standIn().logged).toEqual([
			expect.stringContaining("opened by serve"),
			expect.stringContaining("opened by serve"),
		]);
		expect(new Set(pidsOf(standIn(), "open")).size).toBe(1);
		expect(starts(standIn())).toBe(2);
	});

	test("an open that waited while the settings moved to another store opens there", async () => {
		const pages = standIn().pages();
		standIn().answerWith({ "first hangs hello": true });
		pages.start();
		await until(() => standIn().isTaken("first hangs hello"));
		const waiting = openIn(pages);
		standIn().settings({ enabled: true, instance: "other" });
		await openIn(pages, "pane-2");
		await waiting;
		expect(starts(standIn())).toBe(2);
		expect(standIn().commands().at(-1)?.slice(0, 2)).toEqual([
			"--instance",
			"other",
		]);
	});

	test("new pages go to a second process, and the first ends with its last page", async () => {
		const pages = standIn().pages();
		const first = await openIn(pages);
		standIn().redeploy();
		const second = await openIn(pages, "pane-2");
		const [before = 0, after = 0] = pidsOf(standIn(), "open");
		expect(after).not.toBe(before);
		expect(pidsOf(standIn(), "drain")).toEqual([before]);
		expect(await isServing(pages, first.view.id)).toBe(true);
		expect(isRunning(before)).toBe(true);

		pages.release(owner.id, "pane-1");
		await until(() => !isRunning(before));
		expect(await isServing(pages, second.view.id)).toBe(true);
		expect(starts(standIn())).toBe(2);
	});
});
