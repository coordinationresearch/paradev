import {
	afterEach,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	chmodSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pageAddress, readAnswer, readView } from "./contract";
import { FleetPages, frameAncestor, type PageFrame } from "./fleet-pages";

const PAGE = `fp-${"a".repeat(32)}`;
const OTHER_PAGE = `fp-${"b".repeat(32)}`;
const publish = (n: number) => `pub-${String(n).padStart(32, "0")}`;
const WORKSPACE = "demo-workspace";
const ORIGIN = "http://127.0.0.1:49152";
const versionUrl = (n: number) => `${ORIGIN}/versions/${n}/~invented/`;

const row = (latest: number | null, page = PAGE) => ({
	page,
	binding: `paradev:${WORKSPACE}`,
	title: "Invented page",
	latest,
	updated_at: latest ? "2026-12-23T12:00:04Z" : null,
});
const historyOf = (latest: number, queued: number[] = [], page = PAGE) => ({
	contract: 1,
	ok: true,
	page: row(latest || null, page),
	revisions: Array.from({ length: latest }, (_, i) => ({
		revision: i + 1,
		title: `Invented version ${i + 1}`,
		committed_at: "2026-12-23T12:00:04Z",
	})),
	queued: queued.map((n) => ({
		publish: publish(n),
		title: `Invented publish ${n}`,
		queued_at: "2026-12-23T12:00:10Z",
	})),
});
const readiness = (service: object = {}) => ({
	contract: 1,
	ok: true,
	service: {
		role: "replica",
		enabled: true,
		confirmed_at: "2026-12-23T12:00:00Z",
		age: 42,
		...service,
	},
});
const receipt = (view: object) => ({
	contract: 1,
	ok: true,
	view: {
		page: PAGE,
		revision: 1,
		publish: publish(1),
		state: "committed",
		current: true,
		url: versionUrl(1),
		latest_url: `${ORIGIN}/latest/~invented/`,
		...view,
	},
});
const refusal = (code: string) => ({
	contract: 1,
	ok: false,
	error: { code, message: "/Users/me/secret", retry: false },
});

/** Each answer is a real process, and a busy Mac starts one slowly. */
setDefaultTimeout(30_000);

/** Answers from `answers.json`, by command, and by version for `open`. */
const SERVICE = `#!${process.execPath}
import { appendFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
const dir = dirname(process.argv[1]);
const args = process.argv.slice(2);
appendFileSync(join(dir, "calls.jsonl"), JSON.stringify(args) + "\\n");
const answers = JSON.parse(readFileSync(join(dir, "answers.json"), "utf8"));
const key = args[2] === "open" ? "open " + args[5] : args[2];
const answer = answers[key];
if (answer === undefined) process.exit(2);
await Bun.sleep(answers["wait " + key] ?? 0);
console.log(JSON.stringify(answer));
if (args[2] === "open" && answer.ok) setInterval(() => {}, 1000);
`;

let dir: string;
let pages: FleetPages;
let answers: Record<string, unknown>;
let clock: number;
let frames: PageFrame[];
const owner = {
	id: 7,
	url: "file:///Applications/App.app/index.html#/",
	frames: () => frames,
};
const ref = { workspaceId: WORKSPACE, page: PAGE };
const inPane = { ...ref, paneId: "pane-1" };

const answerWith = (next: Record<string, unknown>) => {
	answers = { ...answers, ...next };
	writeFileSync(join(dir, "answers.json"), JSON.stringify(answers));
};
const settings = (value: unknown) =>
	writeFileSync(join(dir, "settings.json"), JSON.stringify(value));
const calls = (): string[][] => {
	try {
		return readFileSync(join(dir, "calls.jsonl"), "utf8")
			.trim()
			.split("\n")
			.map((line) => JSON.parse(line));
	} catch {
		return [];
	}
};
const opens = () => calls().filter((args) => args[2] === "open");

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), "fleet-pages-"));
	const command = join(dir, "service.mjs");
	writeFileSync(command, SERVICE);
	chmodSync(command, 0o755);
	clock = 1_000_000;
	frames = [];
	answers = {};
	pages = new FleetPages({
		command,
		settingsPath: join(dir, "settings.json"),
		now: () => clock,
	});
	settings({ enabled: true });
	answerWith({
		readiness: readiness(),
		history: historyOf(2),
		list: { contract: 1, ok: true, pages: [row(2)] },
		"open 1": receipt({}),
		"open 2": receipt({
			revision: 2,
			publish: publish(2),
			url: versionUrl(2),
		}),
	});
});
afterEach(() => {
	pages.stopAll();
	rmSync(dir, { recursive: true });
});

describe("opt-in", () => {
	test("without the settings file nothing runs", async () => {
		rmSync(join(dir, "settings.json"));
		expect(await pages.status()).toEqual({ on: false });
		expect(await pages.list(WORKSPACE)).toEqual({
			ok: false,
			code: "disabled",
		});
		expect(await pages.open(owner, inPane)).toEqual({
			ok: false,
			code: "disabled",
		});
		expect(calls()).toEqual([]);
	});

	test.each([
		{},
		{ enabled: "yes" },
		{ enabled: false },
		{ enabled: true, instance: "../live" },
	])("settings %j are off", async (value) => {
		settings(value);
		expect(await pages.status()).toEqual({ on: false });
		expect(calls()).toEqual([]);
	});

	test("a service that is off or missing is off", async () => {
		answerWith({ readiness: readiness({ enabled: false }) });
		expect(await pages.status()).toEqual({ on: false });
		answerWith({ readiness: refusal("no-service") });
		expect(await pages.status()).toEqual({ on: false });
		const missing = new FleetPages({
			command: join(dir, "nothing"),
			settingsPath: join(dir, "settings.json"),
		});
		expect(await missing.status()).toEqual({ on: false });
	});

	test("turning it off ends the page on screen", async () => {
		const opened = await pages.open(owner, inPane);
		if (!opened.ok) throw new Error(opened.code);
		rmSync(join(dir, "settings.json"));
		await pages.status();
		settings({ enabled: true });
		const read = await pages.read({ ...ref, viewId: opened.value.view.id });
		expect(read.ok && read.value.serving).toBe(false);
	});

	test("a service that stops answering keeps the last status for a minute", async () => {
		await pages.status();
		answerWith({ readiness: refusal("busy") });
		clock += 30_000;
		expect(await pages.status()).toEqual({ on: true, ageS: 42 });
		clock += 31_000;
		expect(await pages.status()).toEqual({ on: false, noAnswer: true });
	});

	test("a service too busy to answer isn't called off", async () => {
		answerWith({ readiness: refusal("busy") });
		const noAnswer = { ok: false as const, code: "no-answer" };
		expect(await pages.open(owner, inPane)).toEqual(noAnswer);
		expect(await pages.read(ref)).toEqual(noAnswer);
		expect(await pages.list(WORKSPACE)).toEqual(noAnswer);
		expect(await pages.whyMissing({ ...ref, revision: 1 })).toBe("no-answer");
		expect(opens()).toEqual([]);
	});
});

describe("freshness", () => {
	test("a copy that was never confirmed has no age, the authority is fresh", async () => {
		answerWith({ readiness: readiness({ confirmed_at: null, age: null }) });
		expect(await pages.status()).toEqual({ on: true, ageS: null });
		answerWith({
			readiness: readiness({ role: "authority", confirmed_at: null, age: 0 }),
		});
		clock += 10_001;
		expect(await pages.status()).toEqual({ on: true, ageS: 0 });
	});
});

describe("list", () => {
	test("asks for this workspace and drops a page bound to another", async () => {
		const stray = { ...row(1, OTHER_PAGE), binding: "paradev:other" };
		answerWith({ list: { contract: 1, ok: true, pages: [row(2), stray] } });
		const listed = await pages.list(WORKSPACE);
		expect(listed.ok && listed.value.map((p) => p.page)).toEqual([PAGE]);
		expect(calls().at(-1)).toEqual([
			"--instance",
			"live",
			"list",
			"--binding",
			`paradev:${WORKSPACE}`,
		]);
	});

	test("a settings file that still names a test page opens it nowhere else", async () => {
		const elsewhere = { ...inPane, workspaceId: "another" };
		const denied = { ok: false as const, code: "not-found" };
		settings({ enabled: true, testPage: PAGE });
		expect(await pages.status()).toMatchObject({ on: true });
		expect(await pages.list("another")).toEqual({ ok: true, value: [] });
		expect(await pages.read(elsewhere)).toEqual(denied);
		expect(await pages.open(owner, elsewhere)).toEqual(denied);
		expect(await pages.whyMissing({ ...elsewhere, revision: 1 })).toBe(
			"not-found",
		);
		expect(opens()).toEqual([]);
	});

	test("titles that arrive after it was turned off are dropped", async () => {
		await pages.status();
		answerWith({ "wait list": 150 });
		const listing = pages.list(WORKSPACE);
		await Bun.sleep(20);
		settings({ enabled: false });
		expect(await listing).toEqual({ ok: false, code: "disabled" });
	});
});

describe("whyMissing", () => {
	const syncs = () => calls().filter((args) => args[2] === "sync");

	test("a version that is here needs no pull", async () => {
		expect(await pages.whyMissing({ ...ref, revision: 1 })).toBeNull();
		expect(syncs()).toEqual([]);
	});

	test("a version that isn't here is pulled once, then refused", async () => {
		answerWith({ sync: { contract: 1, ok: true } });
		expect(await pages.whyMissing({ ...ref, revision: 9 })).toBe("not-found");
		expect(syncs()).toHaveLength(1);
	});

	test("off asks the service nothing", async () => {
		settings({ enabled: false });
		expect(await pages.whyMissing({ ...ref, revision: 1 })).toBe("disabled");
		expect(calls()).toEqual([]);
	});
});

describe("open", () => {
	test("opens the newest version, framed by this app alone", async () => {
		const opened = await pages.open(owner, inPane);
		expect(opened.ok && opened.value.view).toMatchObject({
			revision: 2,
			url: versionUrl(2),
		});
		expect(opens()).toEqual([
			[
				"--instance",
				"live",
				"open",
				PAGE,
				"--revision",
				"2",
				"--for",
				"43200",
				"--frame-ancestor",
				"file:",
			],
		]);
	});

	test("opens an older version, and says when a version isn't here", async () => {
		const old = await pages.open(owner, { ...inPane, revision: 1 });
		expect(old.ok && old.value.view).toMatchObject({
			revision: 1,
			title: "Invented version 1",
		});
		expect(old.ok && old.value.history.latest).toBe(2);
		expect(await pages.open(owner, { ...inPane, revision: 9 })).toEqual({
			ok: false,
			code: "not-found",
		});
	});

	test("a page with only queued publishes opens the last one, without a number", async () => {
		const url = `${ORIGIN}/publishes/${publish(8)}/~invented/`;
		answerWith({
			history: historyOf(0, [7, 8]),
			[`open ${publish(8)}`]: receipt({
				revision: null,
				publish: publish(8),
				state: "queued",
				url,
			}),
		});
		const opened = await pages.open(owner, inPane);
		expect(opened.ok && opened.value.view).toMatchObject({
			revision: null,
			publish: publish(8),
			title: "Invented publish 8",
			url,
		});
	});

	test("refuses a stale receipt, for another version than it asked for", async () => {
		answerWith({ "open 2": receipt({}) });
		expect(await pages.open(owner, inPane)).toEqual({
			ok: false,
			code: "mismatch",
		});
	});

	test("the newest request for a pane wins", async () => {
		answerWith({ "wait open 1": 150 });
		const first = pages.open(owner, { ...inPane, revision: 1 });
		const second = pages.open(owner, inPane);
		expect(await first).toEqual({ ok: false, code: "superseded" });
		expect((await second).ok).toBe(true);
	});

	test("a pane closed while its page opens gets no page", async () => {
		const opening = pages.open(owner, inPane);
		pages.release(owner.id, inPane.paneId);
		expect(await opening).toEqual({ ok: false, code: "superseded" });
	});

	test("closing a pane or its window ends its reader, and only its own", async () => {
		const first = await pages.open(owner, inPane);
		const second = await pages.open(owner, { ...inPane, paneId: "pane-2" });
		const third = await pages.open({ ...owner, id: 8 }, inPane);
		if (!first.ok || !second.ok || !third.ok) throw new Error("not opened");
		const serving = async (viewId: string) => {
			const read = await pages.read({ ...ref, viewId });
			return read.ok && read.value.serving;
		};
		pages.release(owner.id, inPane.paneId);
		expect(await serving(first.value.view.id)).toBe(false);
		expect(await serving(second.value.view.id)).toBe(true);
		pages.releaseOwner(owner.id);
		expect(await serving(second.value.view.id)).toBe(false);
		expect(await serving(third.value.view.id)).toBe(true);
	});

	test("a failure carries its code and none of the service's words", async () => {
		answerWith({ history: refusal("corrupt") });
		const opened = await pages.open(owner, inPane);
		expect(opened).toEqual({ ok: false, code: "corrupt" });
	});
});

describe("allowsNavigation", () => {
	const own = versionUrl(2);

	test("a page stays inside its own version", async () => {
		await pages.open(owner, inPane);
		const allows = (target: string) =>
			pages.allowsNavigation(owner.id, [own], target);
		expect(allows(`${own}other.html`)).toBe(true);
		expect(allows(versionUrl(1))).toBe(false);
		expect(allows(`${ORIGIN}/latest/~invented/`)).toBe(false);
		expect(allows("http://127.0.0.1:49153/versions/2/~invented/")).toBe(false);
		expect(allows("https://example.com/")).toBe(false);
		expect(allows("about:blank")).toBe(false);
		expect(allows("file:///etc/hosts")).toBe(false);
	});

	test("still holds after the reader ended, and for a frame inside the page", () => {
		expect(pages.allowsNavigation(owner.id, [own], versionUrl(1))).toBe(false);
		expect(
			pages.allowsNavigation(owner.id, ["", own], "https://example.com/"),
		).toBe(false);
	});

	test("an empty frame opens only the view its own window was given", async () => {
		await pages.open(owner, inPane);
		expect(pages.allowsNavigation(owner.id, [""], own)).toBe(true);
		expect(pages.allowsNavigation(owner.id, [""], versionUrl(1))).toBe(false);
		expect(pages.allowsNavigation(8, [""], own)).toBe(false);
	});

	test("leaves every other frame alone", () => {
		expect(
			pages.allowsNavigation(
				owner.id,
				["https://a.example/"],
				"https://b.example/",
			),
		).toBe(true);
	});
});

describe("scroll", () => {
	test("a reopened version returns to where it was read, another starts at the top", async () => {
		const ran: string[] = [];
		const frameAt = (url: string): PageFrame => ({
			url,
			executeJavaScript: async (code) => {
				ran.push(code);
				return [0, 640];
			},
		});
		frames = [frameAt(versionUrl(2))];
		const first = await pages.open(owner, inPane);
		if (!first.ok) throw new Error(first.code);
		await pages.keepScroll();
		expect(ran).toEqual([]);
		await pages.loaded(owner.id, first.value.view.id);
		await pages.keepScroll();
		pages.release(owner.id, inPane.paneId);

		const again = await pages.open(owner, inPane);
		if (!again.ok) throw new Error(again.code);
		await pages.loaded(owner.id, again.value.view.id);
		expect(ran).toEqual(["[scrollX, scrollY]", "scrollTo(0, 640)"]);

		frames = [frameAt(versionUrl(1))];
		const old = await pages.open(owner, { ...inPane, revision: 1 });
		if (!old.ok) throw new Error(old.code);
		await pages.loaded(owner.id, old.value.view.id);
		expect(ran).toHaveLength(2);
	});
});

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
});
