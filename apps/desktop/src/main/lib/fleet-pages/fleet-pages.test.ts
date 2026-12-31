import { beforeEach, describe, expect, test } from "bun:test";
import type { FleetPages } from "./fleet-pages";
import {
	historyOf,
	PAGE,
	PATHS,
	publish,
	publishUrl,
	queuedReceipt,
	receipt,
	refusal,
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

	describe("open", () => {
		test("opens the newest version, framed by this app alone", async () => {
			const opened = await pages.open(owner, inPane);
			expect(opened.ok && opened.value.view).toMatchObject({
				revision: 2,
				url: versionUrl(2),
			});
			if (path === "serve") {
				expect(standIn().served("open")).toEqual([
					{
						pid: expect.any(Number),
						op: "open",
						page: PAGE,
						binding: `paradev:${WORKSPACE}`,
						ancestor: "file:",
						scripts: 1,
					},
				]);
				return;
			}
			expect(standIn().commands().at(-1)).toEqual([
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
			standIn().answerWith({
				history: historyOf(0, [7, 8]),
				[`open ${publish(8)}`]: queuedReceipt(8),
			});
			const opened = await pages.open(owner, inPane);
			expect(opened.ok && opened.value.view).toMatchObject({
				revision: null,
				publish: publish(8),
				title: "Invented publish 8",
				url: publishUrl(8),
			});
		});

		test("a publish named by the pane opens as itself, over a newer one", async () => {
			standIn().answerWith({
				history: historyOf(2, [7, 8]),
				[`open ${publish(7)}`]: queuedReceipt(7),
			});
			const opened = await pages.open(owner, {
				...inPane,
				publish: publish(7),
			});
			expect(opened.ok && opened.value.view).toMatchObject({
				revision: null,
				publish: publish(7),
				title: "Invented publish 7",
			});
		});

		test("a publish numbered meanwhile opens at its number", async () => {
			standIn().answerWith({ [`open ${publish(1)}`]: receipt({}) });
			const opened = await pages.open(owner, {
				...inPane,
				publish: publish(1),
			});
			expect(opened.ok && opened.value.view).toMatchObject({
				revision: 1,
				publish: publish(1),
			});
		});

		test("a publish this workspace's page doesn't have never opens", async () => {
			const elsewhere = historyOf(1, [7, 8]);
			for (const row of elsewhere.queued) {
				Object.assign(row, {
					binding: `paradev:${row.publish === publish(7) ? "other" : WORKSPACE}`,
				});
			}
			standIn().answerWith({
				history: elsewhere,
				[`open ${publish(7)}`]: queuedReceipt(7),
				[`open ${publish(9)}`]: queuedReceipt(9),
			});
			for (const n of [7, 9]) {
				expect(
					await pages.open(owner, { ...inPane, publish: publish(n) }),
				).toEqual({ ok: false, code: "not-found" });
			}
		});

		test("a number another workspace published to the page never opens here", async () => {
			const shared = historyOf(2);
			for (const row of shared.revisions) {
				Object.assign(row, {
					binding: `paradev:${row.revision === 2 ? "other" : WORKSPACE}`,
				});
			}
			standIn().answerWith({ history: shared });
			expect(await pages.open(owner, { ...inPane, revision: 2 })).toEqual({
				ok: false,
				code: "not-found",
			});
			const read = await pages.read(ref);
			expect(read.ok && read.value.history.latest).toBe(1);
		});

		test("refuses a stale receipt, for another version than it asked for", async () => {
			standIn().answerWith({ "open 2": receipt({}) });
			expect(await pages.open(owner, inPane)).toEqual({
				ok: false,
				code: "mismatch",
			});
		});

		test("the newest request for a pane wins", async () => {
			standIn().answerWith({ "wait open 1": 0.15 });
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
				return read.ok && read.serving;
			};
			pages.release(owner.id, inPane.paneId);
			expect(await serving(first.value.view.id)).toBe(false);
			expect(await serving(second.value.view.id)).toBe(true);
			pages.releaseOwner(owner.id);
			expect(await serving(second.value.view.id)).toBe(false);
			expect(await serving(third.value.view.id)).toBe(true);
		});

		test("a failure carries its code and none of the service's words", async () => {
			standIn().answerWith({ history: refusal("corrupt") });
			const opened = await pages.open(owner, inPane);
			expect(opened).toEqual({ ok: false, code: "corrupt" });
		});
	});
});
