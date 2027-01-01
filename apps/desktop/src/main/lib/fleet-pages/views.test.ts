import { beforeEach, describe, expect, test } from "bun:test";
import type { FleetPages, PageFrame } from "./fleet-pages";
import { GLASS_SCRIPT } from "./glass-script";
import { PINCH_SCRIPT } from "./pinch-script";
import {
	historyOf,
	ORIGIN,
	PAGE,
	PATHS,
	publish,
	publishUrl,
	queuedReceipt,
	receipt,
	useStandIn,
	versionUrl,
	WORKSPACE,
} from "./stand-in.test-support";

const PAGE_SCRIPT = `${GLASS_SCRIPT}\n${PINCH_SCRIPT}`;

let frames: PageFrame[];
const owner = {
	id: 7,
	url: "file:///Applications/App.app/index.html#/",
	frames: () => frames,
};
const ref = { workspaceId: WORKSPACE, page: PAGE };
const PROTOCOL = "location.protocol";
const inPane = { ...ref, paneId: "pane-1" };

describe.each(PATHS)("by %s", (path) => {
	const standIn = useStandIn(path);
	let pages: FleetPages;
	beforeEach(() => {
		frames = [];
		pages = standIn().pages();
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
			expect(allows("http://127.0.0.1:49153/versions/2/~invented/")).toBe(
				false,
			);
			expect(allows("https://example.com/")).toBe(false);
			expect(allows("about:blank")).toBe(false);
			expect(allows("file:///etc/hosts")).toBe(false);
		});

		test("still holds after the reader ended, and for a frame inside the page", () => {
			expect(pages.allowsNavigation(owner.id, [own], versionUrl(1))).toBe(
				false,
			);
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
					if (code === PROTOCOL) return "http:";
					if (code !== PAGE_SCRIPT) ran.push(code);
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
			expect(ran).toEqual([
				"[scrollX, scrollY]",
				'scrollTo({ left: 0, top: 640, behavior: "instant" })',
			]);

			frames = [frameAt(versionUrl(1))];
			const old = await pages.open(owner, { ...inPane, revision: 1 });
			if (!old.ok) throw new Error(old.code);
			await pages.loaded(owner.id, old.value.view.id);
			expect(ran.filter((code) => code.startsWith("scrollTo"))).toHaveLength(1);
		});

		test("a queued publish keeps its place once it has a number", async () => {
			const sent: string[] = [];
			frames = [publishUrl(3), versionUrl(3)].map((url) => ({
				url,
				executeJavaScript: async (code) => {
					if (code === PROTOCOL) return "http:";
					if (code.startsWith("scrollTo")) sent.push(url);
					return [0, 640];
				},
			}));
			standIn().answerWith({
				history: historyOf(2, [3]),
				[`open ${publish(3)}`]: queuedReceipt(3),
				"open 3": receipt({
					revision: 3,
					publish: publish(3),
					url: versionUrl(3),
				}),
			});
			const queued = await pages.open(owner, {
				...inPane,
				publish: publish(3),
			});
			if (!queued.ok) throw new Error(queued.code);
			await pages.loaded(owner.id, queued.value.view.id);
			await pages.keepScroll();
			pages.release(owner.id, inPane.paneId);

			standIn().answerWith({ history: historyOf(3) });
			const numbered = await pages.open(owner, { ...inPane, revision: 3 });
			if (!numbered.ok) throw new Error(numbered.code);
			await pages.loaded(owner.id, numbered.value.view.id);
			expect(sent).toEqual([versionUrl(3)]);
		});

		/** Opens version 1, then 2 in its place. `top` is where each is scrolled. */
		const replaceFirst = async () => {
			const top: Record<string, number> = {};
			const sent: string[] = [];
			frames = [versionUrl(1), versionUrl(2)].map((url) => ({
				url,
				executeJavaScript: async (code) => {
					if (code === PROTOCOL) return "http:";
					const to = /top: (\d+)/.exec(code)?.[1];
					if (code.startsWith("scrollTo") && to) sent.push(`${url} ${to}`);
					return [0, top[url] ?? 0];
				},
			}));
			const first = await pages.open(owner, { ...inPane, revision: 1 });
			if (!first.ok) throw new Error(first.code);
			await pages.loaded(owner.id, first.value.view.id);
			const next = await pages.open(owner, { ...inPane, placeOf: 1 });
			if (!next.ok) throw new Error(next.code);
			const ids = [first.value.view.id, next.value.view.id] as const;
			return { top, sent, ids };
		};

		test("a version that takes another's place starts where the user scrolled to while it loaded", async () => {
			const { top, sent, ids } = await replaceFirst();
			top[versionUrl(1)] = 900;
			expect(await pages.loaded(owner.id, ids[1])).toBe(true);
			expect(sent).toEqual([`${versionUrl(2)} 900`]);
		});

		test("and goes by its own place when its frame loads again", async () => {
			const { top, sent, ids } = await replaceFirst();
			await pages.loaded(owner.id, ids[1]);
			pages.drop(owner.id, ids[0]);
			top[versionUrl(2)] = 300;
			await pages.keepScroll();
			await pages.loaded(owner.id, ids[1]);
			expect(sent).toEqual([`${versionUrl(2)} 300`]);
		});
	});

	test("a page stuck in a loop holds up no other, and isn't asked twice", async () => {
		const never = new Promise<never>(() => {});
		let isStuck = false;
		const asked = new Map<string, number>();
		frames = [versionUrl(1), versionUrl(2)].map((url) => ({
			url,
			executeJavaScript: (code) => {
				if (isStuck && url === versionUrl(1)) {
					asked.set(url, (asked.get(url) ?? 0) + 1);
					return never;
				}
				if (code === "[scrollX, scrollY]") {
					asked.set(url, (asked.get(url) ?? 0) + 1);
				}
				return Promise.resolve(code === PROTOCOL ? "http:" : [0, 0]);
			},
		}));
		const inLoop = standIn().pages({ frameMs: 5 });
		const stuck = await inLoop.open(owner, { ...inPane, revision: 1 });
		const other = await inLoop.open(owner, { ...inPane, paneId: "pane-2" });
		if (!stuck.ok || !other.ok) throw new Error("not opened");
		await inLoop.loaded(owner.id, stuck.value.view.id);
		await inLoop.loaded(owner.id, other.value.view.id);
		isStuck = true;
		void inLoop.keepScroll();
		void inLoop.keepScroll();
		await Bun.sleep(0);
		void inLoop.keepScroll();
		expect(asked.get(versionUrl(1))).toBe(1);
		expect(asked.get(versionUrl(2))).toBe(2);
		expect(await inLoop.loaded(owner.id, stuck.value.view.id)).toBe(false);
	});

	describe("two versions in one pane", () => {
		const serving = async (viewId: string) => {
			const read = await pages.read({ ...ref, viewId });
			return read.serving;
		};
		const openTwo = async () => {
			const first = await pages.open(owner, { ...inPane, revision: 1 });
			const next = await pages.open(owner, inPane);
			if (!first.ok || !next.ok) throw new Error("not opened");
			return [first.value.view.id, next.value.view.id] as const;
		};

		test("the one before it is served until the pane drops it", async () => {
			const [first, next] = await openTwo();
			expect(await serving(first)).toBe(true);
			pages.drop(8, first);
			expect(await serving(first)).toBe(true);
			pages.drop(owner.id, first);
			expect(await serving(first)).toBe(false);
			expect(await serving(next)).toBe(true);
		});

		test("closing the pane ends both", async () => {
			const [first, next] = await openTwo();
			pages.release(owner.id, inPane.paneId);
			expect(await serving(first)).toBe(false);
			expect(await serving(next)).toBe(false);
		});
	});

	test.each([
		["an error page", [versionUrl(2)], "chrome-error:"],
		["no frame", [], "http:"],
	])("a page that ended in %s hasn't loaded", async (_, urls, protocol) => {
		frames = urls.map((url) => ({
			url,
			executeJavaScript: async () => protocol,
		}));
		const opened = await pages.open(owner, inPane);
		if (!opened.ok) throw new Error(opened.code);
		expect(await pages.loaded(owner.id, opened.value.view.id)).toBe(false);
	});

	describe("pinch", () => {
		test("each load of a page's frame gets the app's pinch code", async () => {
			const ran: string[] = [];
			frames = [
				{ url: versionUrl(1), executeJavaScript: async () => {} },
				{
					url: versionUrl(2),
					executeJavaScript: async (code) => {
						if (code === PROTOCOL) return "http:";
						ran.push(code);
					},
				},
			];
			const opened = await pages.open(owner, inPane);
			if (!opened.ok) throw new Error(opened.code);
			await pages.loaded(owner.id, opened.value.view.id);
			await pages.loaded(owner.id, opened.value.view.id);
			expect(ran).toEqual([PAGE_SCRIPT, PAGE_SCRIPT]);
		});
	});
});
