import { beforeEach, describe, expect, test } from "bun:test";
import { rmSync } from "node:fs";
import type { FleetPages, PageFrame } from "./fleet-pages";
import {
	historyOf,
	OTHER_PAGE,
	PAGE,
	PATHS,
	publish,
	queuedReceipt,
	readiness,
	receipt,
	refusal,
	row,
	until,
	useStandIn,
	versionUrl,
	WORKSPACE,
} from "./stand-in.test-support";

const owner = {
	id: 7,
	url: "file:///Applications/App.app/index.html#/",
	frames: () => [],
};
const ref = { workspaceId: WORKSPACE, page: PAGE };
const inPane = { ...ref, paneId: "pane-1" };

describe.each(PATHS)("by %s", (path) => {
	const standIn = useStandIn(path);
	let pages: FleetPages;
	beforeEach(() => {
		pages = standIn().pages();
	});

	describe("opt-in", () => {
		test("without the settings file nothing runs", async () => {
			rmSync(standIn().settingsPath);
			expect(await pages.status()).toEqual({ on: false });
			expect(await pages.list(WORKSPACE)).toEqual({
				ok: false,
				code: "disabled",
			});
			expect(await pages.open(owner, inPane)).toEqual({
				ok: false,
				code: "disabled",
			});
			expect(standIn().commands()).toEqual([]);
		});

		test.each([
			{},
			{ enabled: "yes" },
			{ enabled: false },
			{ enabled: true, instance: "../live" },
		])("settings %j are off", async (value) => {
			standIn().settings(value);
			expect(await pages.status()).toEqual({ on: false });
			expect(standIn().commands()).toEqual([]);
		});

		test("a service that is off or missing is off", async () => {
			standIn().answerWith({ readiness: readiness({ enabled: false }) });
			expect(await pages.status()).toEqual({ on: false });
			standIn().answerWith({ readiness: refusal("no-service") });
			expect(await pages.status()).toEqual({ on: false });
			expect(await pages.open(owner, inPane)).toEqual({
				ok: false,
				code: "disabled",
			});
			const missing = standIn().pages({ command: "/nothing/here" });
			expect(await missing.status()).toEqual({ on: false });
		});

		test("turning it off ends the page on screen", async () => {
			const opened = await pages.open(owner, inPane);
			if (!opened.ok) throw new Error(opened.code);
			rmSync(standIn().settingsPath);
			await pages.status();
			standIn().settings({ enabled: true });
			const read = await pages.read({ ...ref, viewId: opened.value.view.id });
			expect(read.ok && read.serving).toBe(false);
		});

		test("a service that stops answering keeps the last status for a minute", async () => {
			await pages.status();
			standIn().answerWith({ readiness: refusal("busy") });
			standIn().clock += 30_000;
			expect(await pages.status()).toEqual({ on: true, ageS: 42 });
			standIn().clock += 31_000;
			expect(await pages.status()).toEqual({ on: false, noAnswer: true });
		});

		test("a service too busy to answer isn't called off", async () => {
			standIn().answerWith({ readiness: refusal("busy") });
			const noAnswer = { ok: false as const, code: "no-answer" };
			const opened = await pages.open(owner, inPane);
			expect(opened).toEqual(
				path === "calls" ? noAnswer : { ok: false, code: "busy" },
			);
			expect(await pages.read(ref)).toEqual({ ...noAnswer, serving: false });
			expect(await pages.list(WORKSPACE)).toEqual(noAnswer);
			expect(await pages.whyMissing({ ...ref, revision: 1 })).toBe("no-answer");
			expect(standIn().asked("open")).toBe(path === "calls" ? 0 : 1);
		});
	});

	describe("freshness", () => {
		test("a copy that was never confirmed has no age, the authority is fresh", async () => {
			standIn().answerWith({
				readiness: readiness({ confirmed_at: null, age: null }),
			});
			expect(await pages.status()).toEqual({ on: true, ageS: null });
			standIn().answerWith({
				readiness: readiness({ role: "authority", confirmed_at: null, age: 0 }),
			});
			standIn().clock += 10_001;
			expect(await pages.status()).toEqual({ on: true, ageS: 0 });
		});
	});

	describe("list", () => {
		test("asks for this workspace and drops a page bound to another", async () => {
			const stray = { ...row(1, OTHER_PAGE), binding: "paradev:other" };
			standIn().answerWith({
				list: { contract: 1, ok: true, pages: [row(2), stray] },
			});
			const listed = await pages.list(WORKSPACE);
			expect(listed.ok && listed.value.map((p) => p.page)).toEqual([PAGE]);
			const binding = `paradev:${WORKSPACE}`;
			if (path === "calls") {
				expect(standIn().commands().at(-1)).toEqual([
					"--instance",
					"live",
					"list",
					"--binding",
					binding,
				]);
			} else expect(standIn().served("list")).toMatchObject([{ binding }]);
		});

		test("a settings file that still names a test page opens it nowhere else", async () => {
			const elsewhere = { ...inPane, workspaceId: "another" };
			const denied = { ok: false as const, code: "not-found" };
			standIn().settings({ enabled: true, testPage: PAGE });
			expect(await pages.status()).toMatchObject({ on: true });
			expect(await pages.list("another")).toEqual({ ok: true, value: [] });
			expect(await pages.read(elsewhere)).toEqual({
				...denied,
				serving: false,
			});
			expect(await pages.open(owner, elsewhere)).toEqual(denied);
			expect(await pages.whyMissing({ ...elsewhere, revision: 1 })).toBe(
				"not-found",
			);
			if (path === "calls") expect(standIn().asked("open")).toBe(0);
		});

		test("titles that arrive after it was turned off are dropped", async () => {
			await pages.status();
			standIn().answerWith({ "wait list": 0.15 });
			const listing = pages.list(WORKSPACE);
			await Bun.sleep(20);
			standIn().settings({ enabled: false });
			expect(await listing).toEqual({ ok: false, code: "disabled" });
		});
	});

	describe("a page on its way", () => {
		const awaits = publish(9);
		const withCopy = (copy: unknown) =>
			standIn().answerWith({
				history: refusal("not-found"),
				readiness: readiness({ copy }),
			});

		test("a look that doesn't find it says how the copying goes", async () => {
			withCopy({ code: "unreachable", pages: [OTHER_PAGE] });
			const confirmedAt = Date.parse("2026-12-23T12:00:00Z");
			expect(await pages.read({ ...ref, awaits })).toEqual({
				ok: false,
				code: "not-found",
				serving: false,
				copy: { isCopying: false, code: "unreachable", confirmedAt },
			});
			withCopy({ code: null, pages: [PAGE] });
			standIn().clock += 10_001;
			expect((await pages.read({ ...ref, awaits })).copy).toMatchObject({
				isCopying: true,
			});
		});

		test("a service that says nothing of it, or something else, is still on", async () => {
			for (const copy of [undefined, "soon"]) {
				withCopy(copy);
				standIn().clock += 10_001;
				const read = await pages.read({ ...ref, awaits });
				expect(read).toEqual({ ok: false, code: "not-found", serving: false });
			}
		});
	});

	describe("hasPane", () => {
		const second = { ...ref, publish: publish(2) };

		test("is false until the page is here", async () => {
			expect(await pages.hasPane({ ...ref, publish: publish(9) })).toBe(false);
			expect(await pages.hasPane({ ...ref, revision: 9 })).toBe(false);
			expect(standIn().asked("open")).toBe(0);
		});

		test("waits for the pane that looks for it", async () => {
			await pages.read({ ...ref, awaits: second.publish });
			expect(await pages.hasPane(second)).toBe(false);
			expect(await pages.hasPane({ ...ref, revision: 2 })).toBe(false);
		});

		test("a page that opened in a pane isn't there until it has loaded", async () => {
			standIn().answerWith({
				[`open ${publish(2)}`]: receipt({
					revision: 2,
					publish: publish(2),
					url: versionUrl(2),
				}),
			});
			const frame: PageFrame = {
				url: versionUrl(2),
				executeJavaScript: async () => "http:",
			};
			const opened = await pages.open(
				{ ...owner, frames: () => [frame] },
				{ ...inPane, publish: second.publish },
			);
			if (!opened.ok) throw new Error(opened.code);
			expect(await pages.hasPane(second)).toBe(false);
			await pages.loaded(owner.id, opened.value.view.id);
			expect(await pages.hasPane(second)).toBe(true);
		});

		test("one that a pane is opening isn't there yet", async () => {
			standIn().answerWith({
				"wait open 2": 0.2,
				[`open ${publish(2)}`]: receipt({
					revision: 2,
					publish: publish(2),
					url: versionUrl(2),
				}),
			});
			const opening = pages.open(owner, { ...inPane, revision: 2 });
			expect(await pages.hasPane(second)).toBe(false);
			await opening;
		});

		test("one that a pane just missed is waited for before its first look", async () => {
			const late = { ...ref, publish: publish(9) };
			standIn().answerWith({ [`open ${publish(9)}`]: queuedReceipt(9) });
			const missed = await pages.open(owner, {
				...inPane,
				publish: late.publish,
			});
			expect(missed).toEqual({ ok: false, code: "not-found" });
			standIn().answerWith({ history: historyOf(2, [9]) });
			expect(await pages.hasPane(late)).toBe(false);
		});

		test("with no pane looking, says whether one could open it", async () => {
			standIn().answerWith({
				[`open ${publish(2)}`]: receipt({
					revision: 2,
					publish: publish(2),
					url: versionUrl(2),
				}),
			});
			await pages.read({ ...ref, awaits: second.publish });
			standIn().clock += 61_000;
			expect(await pages.hasPane(second)).toBe(false);
			standIn().clock += 30_000;
			expect(await pages.hasPane(second)).toBe(true);
			if (path === "calls") return;
			await until(() => standIn().served("release").length === 1);
			standIn().answerWith({
				[`open ${publish(2)}`]: refusal("corrupt"),
			});
			expect(await pages.hasPane(second)).toBe(false);
		});
	});

	describe("whyMissing", () => {
		test("a version that is here needs no pull", async () => {
			expect(await pages.whyMissing({ ...ref, revision: 1 })).toBeNull();
			expect(standIn().asked("sync")).toBe(0);
		});

		test("a version that isn't here is pulled once, then refused", async () => {
			standIn().answerWith({ sync: { contract: 1, ok: true } });
			expect(await pages.whyMissing({ ...ref, revision: 9 })).toBe("not-found");
			expect(standIn().asked("sync")).toBe(1);
		});

		test("a queued publish is here, also once it has its number", async () => {
			standIn().answerWith({ history: historyOf(2, [7]) });
			const why = (n: number) =>
				pages.whyMissing({ ...ref, publish: publish(n) });
			expect(await why(7)).toBeNull();
			expect(await why(2)).toBeNull();
		});

		test("a publish that isn't here is refused without a pull, as only its own Mac has it", async () => {
			expect(await pages.whyMissing({ ...ref, publish: publish(9) })).toBe(
				"not-found",
			);
			expect(standIn().asked("sync")).toBe(0);
		});

		test("off asks the service nothing", async () => {
			standIn().settings({ enabled: false });
			expect(await pages.whyMissing({ ...ref, revision: 1 })).toBe("disabled");
			expect(standIn().commands()).toEqual([]);
		});
	});
});
