import { beforeEach, describe, expect, test } from "bun:test";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PageRequest } from "shared/types/fleet-pages";
import {
	FleetUpkeepFiles,
	type OfferedPageRequest,
} from "./fleet-upkeep-service";
import { PRIVATE_REQUESTS } from "./private-requests";

const PAGE = `fp-${"a".repeat(32)}`;
const PUBLISH = `pub-${"b".repeat(32)}`;
const NOW = 1_798_000_000;
const WINDOW = 1;

let dir: string;
let clock: number;
let isOn: boolean;
let answer: () => Promise<string | null>;
let checks: number;
/** Whether a pane has the page it waits for. */
let hasLoaded: () => Promise<boolean>;

/** A number is a revision; text is a publish that has none yet. */
const versionOf = (version: number | string) =>
	typeof version === "number" ? { revision: version } : { publish: version };
const askPrivate = (
	at: number,
	version: number | string = 1,
	workspace = "ws-a",
	title?: string,
) =>
	writeFileSync(
		join(dir, PRIVATE_REQUESTS, `${workspace}.json`),
		JSON.stringify({
			contract: 1,
			kind: "private-page",
			workspace,
			page: PAGE,
			...versionOf(version),
			at,
			title,
		}),
	);
const askCloud = (at: number, slug = "plan") =>
	writeFileSync(join(dir, "pages/ws-a.json"), JSON.stringify({ slug, at }));
const shown = () => JSON.parse(readFileSync(join(dir, "shown.json"), "utf8"));
const claimOf = (at: number, version: number | string = 1) => ({
	workspaceId: "ws-a",
	at,
	page: PAGE,
	...versionOf(version),
});

/** The app started again on the same folder. */
async function startApp({ isTestCopy = false } = {}) {
	let quit = () => {};
	const files = new FleetUpkeepFiles({
		dir,
		privatePages: {
			isEnabled: () => isOn,
			whyMissing: async () => {
				checks += 1;
				return answer();
			},
			hasPane: () => hasLoaded(),
		},
		onQuit: (write) => {
			quit = write;
		},
		startedAt: async () => "Wed Dec 23 12:00:00 2026",
		nowS: () => clock,
		isTestCopy,
	});
	const offers: PageRequest[] = [];
	files.on(
		"page",
		({ targetWebContentsId: _, ...request }: OfferedPageRequest) =>
			offers.push(request),
	);
	files.currentRules();
	await Bun.sleep(0);
	/** A window loads, which also makes main look at the files. */
	const loadWindow = () => files.addSubscriber(WINDOW);
	const reloadWindow = () => {
		files.removeSubscriber(WINDOW);
		files.addSubscriber(WINDOW);
	};
	return { files, offers, loadWindow, reloadWindow, quit: () => quit() };
}

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), "fleet-upkeep-service-"));
	mkdirSync(join(dir, "pages"));
	mkdirSync(join(dir, PRIVATE_REQUESTS));
	clock = NOW;
	isOn = true;
	checks = 0;
	hasLoaded = async () => false;
	answer = async () => null;
});

test("a test copy leaves the pages and the answer file to the installed app", async () => {
	askCloud(NOW - 5);
	const copy = await startApp({ isTestCopy: true });
	copy.loadWindow();
	copy.files.report(WINDOW, { "ws-a": true });
	expect(copy.offers).toEqual([]);
	expect(await copy.files.claim({ workspaceId: "ws-a", at: NOW - 5 })).toBe(
		false,
	);
	expect(existsSync(join(dir, "shown.json"))).toBe(false);

	const installed = await startApp();
	installed.loadWindow();
	expect(installed.offers).toHaveLength(1);
});

describe("a private page request", () => {
	test("reaches a window with its page and version, and is recorded once opened", async () => {
		askPrivate(NOW - 5, 3);
		const { files, offers, loadWindow } = await startApp();
		loadWindow();
		expect(offers).toEqual([claimOf(NOW - 5, 3)]);
		expect(await files.claim(claimOf(NOW - 5, 3))).toBe(true);
		expect(shown()).toMatchObject({
			pages: { "ws-a": { slug: null, opened: NOW - 5 } },
			private: {
				"ws-a": { page: PAGE, revision: 3, at: NOW - 5, state: "opened" },
			},
		});
	});

	test("waits through a window reload, and never opens twice after a restart", async () => {
		askPrivate(NOW - 5);
		const first = await startApp();
		first.loadWindow();
		first.reloadWindow();
		expect(first.offers).toHaveLength(2);
		expect(await first.files.claim(claimOf(NOW - 5))).toBe(true);
		first.reloadWindow();
		expect(first.offers).toHaveLength(2);

		const second = await startApp();
		second.loadWindow();
		expect(second.offers).toEqual([]);
		expect(await second.files.claim(claimOf(NOW - 5))).toBe(false);
		expect(shown().private["ws-a"]).toMatchObject({
			revision: 1,
			state: "opened",
		});
	});

	test("an unopened one is offered again after a restart", async () => {
		askPrivate(NOW - 5);
		(await startApp()).loadWindow();
		const second = await startApp();
		second.loadWindow();
		expect(second.offers).toEqual([claimOf(NOW - 5)]);
	});

	test("a claim for another version or kind than the file's is refused", async () => {
		askPrivate(NOW - 5, 2);
		const { files } = await startApp();
		expect(await files.claim(claimOf(NOW - 5, 1))).toBe(false);
		expect(await files.claim({ workspaceId: "ws-a", at: NOW - 5 })).toBe(false);
		expect(checks).toBe(0);
	});
});

describe("a request for a publish with no number yet", () => {
	const at = NOW - 5;

	test("is claimed once, and shown.json names the publish", async () => {
		askPrivate(at, PUBLISH);
		const { files, offers, loadWindow, reloadWindow } = await startApp();
		loadWindow();
		expect(offers).toEqual([claimOf(at, PUBLISH)]);
		expect(await files.claim(claimOf(at, PUBLISH))).toBe(true);
		expect(await files.claim(claimOf(at, PUBLISH))).toBe(false);
		reloadWindow();
		expect(offers).toHaveLength(1);
		expect(shown().private).toEqual({
			"ws-a": { page: PAGE, publish: PUBLISH, at, state: "opened" },
		});
	});

	test("never opens again: not after a restart, and not once its file has the number", async () => {
		askPrivate(at, PUBLISH);
		const first = await startApp();
		expect(await first.files.claim(claimOf(at, PUBLISH))).toBe(true);
		const second = await startApp();
		second.loadWindow();
		askPrivate(at, 4);
		second.reloadWindow();
		expect(await second.files.claim(claimOf(at, 4))).toBe(false);
		const third = await startApp();
		third.loadWindow();
		expect([...second.offers, ...third.offers]).toEqual([]);
		expect(await third.files.claim(claimOf(at, 4))).toBe(false);
	});

	test("answers for the number once the file has it, so Fleet stops waiting", async () => {
		askPrivate(at, PUBLISH);
		const { files, loadWindow } = await startApp();
		expect(await files.claim(claimOf(at, PUBLISH))).toBe(true);
		askPrivate(at, 4);
		loadWindow();
		expect(shown().private).toEqual({
			"ws-a": { page: PAGE, revision: 4, at, state: "opened" },
		});
	});

	test("numbered between the offer and the claim, it is offered again by its number", async () => {
		askPrivate(at, PUBLISH);
		const { files, offers, loadWindow } = await startApp();
		loadWindow();
		askPrivate(at, 4);
		expect(await files.claim(claimOf(at, PUBLISH))).toBe(false);
		files.addSubscriber(WINDOW);
		expect(offers).toEqual([claimOf(at, PUBLISH), claimOf(at, 4)]);
		expect(await files.claim(claimOf(at, 4))).toBe(true);
	});

	test("numbered after it was refused, it is offered at once", async () => {
		askPrivate(at, PUBLISH);
		const { files, offers, loadWindow, reloadWindow } = await startApp();
		loadWindow();
		answer = async () => "not-found";
		expect(await files.claim(claimOf(at, PUBLISH))).toBe(false);
		askPrivate(at, 4);
		reloadWindow();
		expect(offers.at(-1)).toEqual(claimOf(at, 4));
	});
});

describe("a request for a page whose files aren't here yet", () => {
	const at = NOW - 5;
	const TITLE = "Invented plan";
	const entry = (state: string, version: number | string = PUBLISH) => ({
		"ws-a": { page: PAGE, ...versionOf(version), at, state },
	});
	const claimed = async () => {
		askPrivate(at, PUBLISH, "ws-a", TITLE);
		const app = await startApp();
		app.loadWindow();
		expect(await app.files.claim(claimOf(at, PUBLISH))).toBe(true);
		return app;
	};
	/** Main looks at the files, and hears if the page has loaded. */
	const scan = async ({ loadWindow }: Awaited<ReturnType<typeof startApp>>) => {
		loadWindow();
		await Bun.sleep(0);
	};

	test("opens at once with its title, which shown.json never has", async () => {
		answer = async () => "not-found";
		const { offers } = await claimed();
		expect(offers).toEqual([{ ...claimOf(at, PUBLISH), title: TITLE }]);
		expect(checks).toBe(0);
		expect(shown().private).toEqual(entry("loading"));
		expect(shown().pages["ws-a"].opened).toBe(at);
	});

	test("is opened once a pane has the page, not when its file changes form", async () => {
		const app = await claimed();
		await scan(app);
		askPrivate(at, PUBLISH);
		await scan(app);
		expect(shown().private).toEqual(entry("loading"));
		askPrivate(at, 4);
		await scan(app);
		expect(shown().private).toEqual(entry("loading", 4));
		hasLoaded = async () => true;
		clock += 61;
		await scan(app);
		expect(shown().private).toEqual(entry("opened", 4));
	});

	test("isn't looked for until its window had time to open the pane", async () => {
		hasLoaded = async () => true;
		const app = await claimed();
		await scan(app);
		expect(shown().private).toEqual(entry("loading"));
		clock += 3;
		await scan(app);
		expect(shown().private).toEqual(entry("opened"));
	});

	test("never opens again after a restart, and is still waited for", async () => {
		const first = await claimed();
		first.quit();
		const second = await startApp();
		await scan(second);
		expect(shown().private).toEqual(entry("loading"));
		askPrivate(at, 4);
		second.reloadWindow();
		expect(second.offers).toEqual([]);
		expect(await second.files.claim(claimOf(at, 4))).toBe(false);
		hasLoaded = async () => true;
		clock += 61;
		await scan(second);
		first.reloadWindow();
		expect(shown()).toMatchObject({
			upkeep: 1,
			private: entry("opened", 4),
		});
	});

	test("gives way to a newer one while main looks for it", async () => {
		const app = await claimed();
		const looking = Promise.withResolvers<boolean>();
		hasLoaded = () => looking.promise;
		app.loadWindow();
		clock += 3;
		app.loadWindow();
		askPrivate(NOW - 1, 2);
		expect(await app.files.claim(claimOf(NOW - 1, 2))).toBe(true);
		looking.resolve(true);
		await Bun.sleep(0);
		expect(shown().private["ws-a"]).toMatchObject({
			revision: 2,
			at: NOW - 1,
			state: "opened",
		});
	});
});

test("shown.json says what this app takes only beside its private pages", async () => {
	askPrivate(NOW - 5);
	const { files } = await startApp();
	expect(shown()).toMatchObject({ privateQueued: true, privateComing: true });
	isOn = false;
	files.addSubscriber(WINDOW);
	expect(shown()).not.toHaveProperty("privateQueued");
	expect(shown()).not.toHaveProperty("privateComing");
});

describe("competing requests", () => {
	test("only the newest of a cloud and a private request is offered", async () => {
		askCloud(NOW - 9);
		askPrivate(NOW - 5);
		const { files, offers, loadWindow, reloadWindow } = await startApp();
		loadWindow();
		expect(offers).toEqual([claimOf(NOW - 5)]);
		expect(await files.claim({ workspaceId: "ws-a", at: NOW - 9 })).toBe(false);
		expect(await files.claim(claimOf(NOW - 5))).toBe(true);
		reloadWindow();
		expect(offers).toHaveLength(1);
		askCloud(NOW - 1, "newer");
		reloadWindow();
		expect(offers.at(-1)).toEqual({
			workspaceId: "ws-a",
			slug: "newer",
			at: NOW - 1,
		});
	});

	test("one replaced while its page was being checked doesn't open", async () => {
		askPrivate(NOW - 5);
		const { files, offers, loadWindow, reloadWindow } = await startApp();
		loadWindow();
		answer = async () => {
			askPrivate(NOW - 1, 2);
			return null;
		};
		expect(await files.claim(claimOf(NOW - 5))).toBe(false);
		expect(shown().pages).toEqual({});
		answer = async () => null;
		reloadWindow();
		expect(offers.at(-1)).toEqual(claimOf(NOW - 1, 2));
		expect(await files.claim(claimOf(NOW - 1, 2))).toBe(true);
	});

	test("each workspace has its own", async () => {
		askPrivate(NOW - 5, 1, "ws-a");
		askPrivate(NOW - 4, 1, "ws-b");
		const { files, offers, loadWindow } = await startApp();
		loadWindow();
		expect(offers.map((o) => o.workspaceId).sort()).toEqual(["ws-a", "ws-b"]);
		const crossed = { ...claimOf(NOW - 4), workspaceId: "ws-a" };
		expect(await files.claim(crossed)).toBe(false);
	});
});

describe("a page that can't open here", () => {
	test("is recorded as refused, waits longer each time, and opens no cloud page", async () => {
		askCloud(NOW - 9);
		askPrivate(NOW - 5);
		const { files, offers, loadWindow, reloadWindow } = await startApp();
		loadWindow();
		answer = async () => "not-found";
		expect(await files.claim(claimOf(NOW - 5))).toBe(false);
		expect(shown()).toMatchObject({
			pages: {},
			private: { "ws-a": { state: "refused", code: "not-found" } },
		});
		reloadWindow();
		expect(offers).toHaveLength(1);
		clock += 31;
		reloadWindow();
		expect(offers).toHaveLength(2);
		expect(await files.claim(claimOf(NOW - 5))).toBe(false);
		clock += 31;
		reloadWindow();
		expect(offers).toHaveLength(2);
		clock += 30;
		reloadWindow();
		expect(offers).toEqual(Array(3).fill(claimOf(NOW - 5)));
		answer = async () => null;
		expect(await files.claim(claimOf(NOW - 5))).toBe(true);
		expect(shown().private["ws-a"].state).toBe("opened");
	});
});

describe("private pages off", () => {
	test("reads no private request, and shown.json says nothing of them", async () => {
		isOn = false;
		askCloud(NOW - 9);
		askPrivate(NOW - 5);
		const { files, offers, loadWindow } = await startApp();
		loadWindow();
		expect(offers).toEqual([
			{ workspaceId: "ws-a", slug: "plan", at: NOW - 9 },
		]);
		expect(await files.claim(claimOf(NOW - 5))).toBe(false);
		expect(checks).toBe(0);
		expect(await files.claim({ workspaceId: "ws-a", at: NOW - 9 })).toBe(true);
		expect(shown()).not.toHaveProperty("private");
	});

	test("turned off during the check, it doesn't open", async () => {
		askPrivate(NOW - 5);
		const { files } = await startApp();
		answer = async () => {
			isOn = false;
			return "disabled";
		};
		expect(await files.claim(claimOf(NOW - 5))).toBe(false);
	});
});
