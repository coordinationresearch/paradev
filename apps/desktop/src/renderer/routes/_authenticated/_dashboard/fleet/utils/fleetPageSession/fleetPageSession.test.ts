import { beforeEach, describe, expect, test } from "bun:test";
import type {
	FleetPageCopy,
	FleetPageHistory,
	FleetPageLooked,
	FleetPageOpened,
	FleetPagesAnswer,
} from "shared/types/fleet-pages";
import {
	type FleetPageChoice,
	type FleetPageClient,
	FleetPageSession,
	isStaleCopy,
	newerRevision,
	waitOf,
} from "./fleetPageSession";

const PAGE = `fp-${"a".repeat(32)}`;
const NOW = 1_000_000_000;
const publish = (n: number) => `pub-${n}`;

const historyOf = (
	latest: number,
	queued: number[] = [],
): FleetPageHistory => ({
	page: PAGE,
	title: "Invented page",
	latest: latest || null,
	updatedAt: null,
	revisions: Array.from({ length: latest }, (_, i) => ({
		revision: i + 1,
		publish: publish(i + 1),
		title: "Invented page",
		committedAt: "2026-12-23T12:00:04Z",
	})),
	queued: queued.map((n) => ({
		publish: publish(n),
		title: "Invented page",
		queuedAt: "",
	})),
});
/** Publish `n` got the newest number, `latest`. */
const numbered = (latest: number, n: number): FleetPageHistory => {
	const history = historyOf(latest);
	Object.assign(history.revisions.at(-1) ?? {}, { publish: publish(n) });
	return history;
};
const no = (code: string) => ({ ok: false as const, code });

/** A service with one page, whose answers a test changes as it goes. */
class FakeService implements FleetPageClient {
	history = historyOf(2);
	ageS: number | null = 42;
	refusal: string | null = null;
	serving = true;
	calls: string[] = [];
	placesOf: (number | string | undefined)[] = [];
	/** Publishes this Mac no longer has. */
	gone: string[] = [];
	released: string[] = [];
	dropped: string[] = [];
	isThere = true;
	copy: FleetPageCopy | undefined;
	/** The page isn't on this Mac at all. */
	isUnknown = false;
	onSync = () => {};
	private views = 0;

	async read(): Promise<FleetPageLooked> {
		this.calls.push("read");
		const { history, ageS, serving, copy } = this;
		if (this.isUnknown) return { ...no("not-found"), serving, copy };
		if (this.refusal) return { ...no(this.refusal), serving };
		const value = { history, ageS, isFast: true };
		return { ok: true, value, serving, copy };
	}

	async open({
		revision,
		publish: asked,
		placeOf,
	}: FleetPageChoice & { placeOf?: number | string }): Promise<
		FleetPagesAnswer<FleetPageOpened>
	> {
		this.calls.push(`open ${asked ?? revision ?? "newest"}`);
		this.placesOf.push(placeOf);
		if (this.refusal) return no(this.refusal);
		const { history, ageS } = this;
		if (this.isUnknown) return no("not-found");
		if (asked && this.gone.includes(asked)) return no("not-found");
		const known = history.revisions.find((r) => r.publish === asked);
		const number = asked
			? (known?.revision ?? null)
			: (revision ?? history.latest);
		const at = history.revisions.find((r) => r.revision === number);
		if (number !== null && number > (history.latest ?? 0)) {
			return no("not-found");
		}
		this.serving = true;
		this.views += 1;
		const queued = history.queued.at(-1)?.publish ?? "";
		return {
			ok: true,
			value: {
				history,
				ageS,
				isFast: true,
				view: {
					id: `view-${this.views}`,
					title: "Invented page",
					url: `http://127.0.0.1:1/versions/${number ?? asked}/~t/`,
					revision: number,
					publish: asked ?? at?.publish ?? queued,
				},
			},
		};
	}

	async sync() {
		this.calls.push("sync");
		this.onSync();
		return { ok: true as const, value: null };
	}

	release(paneId: string) {
		this.released.push(paneId);
	}

	drop(viewId: string) {
		this.dropped.push(viewId);
	}

	async loaded() {
		return this.isThere;
	}

	shown() {}
}

const REF = { workspaceId: "demo", page: PAGE };
const never = () => new Promise<void>(() => {});

/** A pane whose frames load at once. */
class LoadingAtOnce extends FleetPageSession {
	override async show(
		...asked: Parameters<FleetPageSession["show"]>
	): Promise<void> {
		await super.show(...asked);
		await this.arrived(this.store.getState().pending?.id ?? "");
	}
}

let service: FakeService;
let session: FleetPageSession;
const state = () => session.store.getState();
const shown = () => state().view?.revision;

beforeEach(() => {
	service = new FakeService();
	session = new LoadingAtOnce(service, REF, { now: () => NOW, wait: never });
});

describe("versions", () => {
	test("a look finds a newer version, and a new open shows it", async () => {
		await session.show({});
		service.history = historyOf(3);
		await session.refresh();
		expect(shown()).toBe(2);
		expect(newerRevision(state())).toBe(3);
		await session.show({});
		expect(shown()).toBe(3);
		expect(newerRevision(state())).toBeNull();
	});

	test("an older version the user picked stays put", async () => {
		await session.show({ revision: 1 });
		service.history = historyOf(3);
		await session.refresh();
		expect(shown()).toBe(1);
		expect(newerRevision(state())).toBeNull();
	});

	test("a queued page turns to a number only once it has one", async () => {
		service.history = historyOf(0, [7, 8]);
		await session.show({});
		expect(state().view).toMatchObject({
			revision: null,
			publish: publish(8),
		});
		service.history = historyOf(1, [8]);
		await session.refresh();
		expect(newerRevision(state())).toBeNull();
		service.history = historyOf(2);
		await session.refresh();
		expect(newerRevision(state())).toBe(2);
	});
});

describe("a queued publish that gets its number", () => {
	let saved: FleetPageChoice[];
	beforeEach(async () => {
		saved = [];
		session = new LoadingAtOnce(service, REF, {
			now: () => NOW,
			wait: never,
			onShown: (choice) => saved.push(choice),
		});
		service.history = historyOf(2, [8]);
		await session.want({ publish: publish(8), follows: true });
	});
	const opens = () => service.calls.filter((call) => call.startsWith("open"));

	test("keeps the same view, which now has the number", async () => {
		const { view } = state();
		service.history = numbered(3, 8);
		await session.refresh();
		expect(state()).toMatchObject({
			view: { ...view, revision: 3 },
			pending: null,
			replaced: null,
			choice: { revision: 3, follows: true },
		});
		expect(newerRevision(state())).toBeNull();
		expect(saved).toEqual([
			{ publish: publish(8), follows: true },
			{ revision: 3, follows: true },
		]);
		expect([opens().length, service.dropped]).toEqual([1, []]);
	});

	test("keeps it too when the user is asked to look at that number", async () => {
		const { view } = state();
		service.history = numbered(3, 8);
		await session.want({ revision: 3, follows: true });
		expect(state().view).toEqual({ ...view, revision: 3 } as typeof view);
		await session.want({ publish: publish(8), follows: true });
		expect(state().view?.id).toBe(view?.id as string);
		expect(opens()).toHaveLength(1);
	});

	test("keeps it when the user asks for the newest, as a number out now is older", async () => {
		const { view } = state();
		await session.want({ follows: true });
		expect(state().view).toEqual(view);
		expect(opens()).toHaveLength(1);
	});

	test("turns to a newer version from there, and names the one it was", async () => {
		service.history = { ...numbered(3, 8), latest: 4 };
		service.history.revisions.push(...historyOf(4).revisions.slice(3));
		await session.refresh();
		expect(newerRevision(state())).toBe(4);
		await session.want({ revision: 4, follows: true }, { isUnasked: true });
		expect(state().replaced).toBe(3);
	});

	test("stays put when the user picked it, as any version the user picks does", async () => {
		await session.want({ publish: publish(8), follows: false });
		service.history = numbered(3, 8);
		await session.refresh();
		service.history = historyOf(4);
		await session.refresh();
		expect(shown()).toBe(3);
		expect(newerRevision(state())).toBeNull();
	});

	test("doesn't bring it back when the number comes with the version the user picked", async () => {
		service.history = numbered(3, 8);
		await session.want({ revision: 1 });
		expect(state().choice).toEqual({ revision: 1, follows: false });
		expect(saved).toEqual([
			{ publish: publish(8), follows: true },
			{ revision: 1, follows: false },
		]);
	});

	test("gives its scroll place to the queued one that takes its place", async () => {
		service.history = historyOf(2, [8, 9]);
		await session.want({ publish: publish(9), follows: true });
		expect(state().view?.publish).toBe(publish(9));
		expect(state().replaced).toBeNull();
		expect(service.placesOf).toEqual([undefined, publish(8)]);
	});

	test("isn't called a new version when the app starts again after it", async () => {
		service.history = numbered(3, 8);
		const last = { publish: publish(8), follows: true };
		session = new LoadingAtOnce(service, REF, { lastShown: last });
		await session.want(last);
		expect(shown()).toBe(3);
		expect(state().replaced).toBeNull();
	});
});

test("a followed publish this Mac no longer has opens the newest, without a pull", async () => {
	service.gone = [publish(8)];
	await session.want({ publish: publish(8), follows: true });
	expect(shown()).toBe(2);
	expect(service.calls).toEqual([`open ${publish(8)}`, "open newest"]);
});

describe("a publish whose files aren't on this Mac yet", () => {
	const COMING = { publish: publish(8), follows: true };
	const copyOf = (change: Partial<FleetPageCopy> = {}): FleetPageCopy => ({
		isCopying: false,
		code: null,
		confirmedAt: null,
		...change,
	});
	const arrive = (history: FleetPageHistory) => {
		service.history = history;
		service.isUnknown = false;
		service.gone = [];
	};
	beforeEach(() => {
		service.gone = [publish(8)];
	});

	test("loads without a pull, and opens in place once a look lists it", async () => {
		service.isUnknown = true;
		await session.want(COMING);
		await session.refresh();
		await session.check();
		expect(state()).toMatchObject({ phase: "loading", view: null });
		arrive(numbered(1, 8));
		await session.refresh();
		expect(state()).toMatchObject({
			phase: "ready",
			view: { revision: 1, publish: publish(8) },
			choice: { revision: 1, follows: true },
			awaited: null,
		});
		expect(service.calls).not.toContain("sync");
	});

	test("leaves the older version up until then, in the same view", async () => {
		await session.want({});
		const { view } = state();
		await session.want(COMING);
		await session.refresh();
		expect(state()).toMatchObject({
			phase: "ready",
			view,
			choice: { revision: 2, follows: true },
			awaited: { publish: publish(8) },
		});
		arrive(numbered(3, 8));
		await session.refresh();
		expect(state()).toMatchObject({
			view: { revision: 3 },
			replaced: 2,
			awaited: null,
		});
		expect(service.calls).not.toContain("sync");
	});

	test("is still waited for after the user left the workspace and came back", async () => {
		const onTheWay = new Map();
		let now = NOW;
		const start = () =>
			new LoadingAtOnce(service, REF, {
				now: () => now,
				wait: never,
				onTheWay,
			});
		const first = start();
		await first.want(COMING);
		const { choice, awaited } = first.store.getState();
		expect(choice).toEqual({ revision: 2, follows: true });
		first.stop();
		now += 60_000;
		const second = start();
		await second.want(choice);
		expect(second.store.getState()).toMatchObject({
			view: { revision: 2 },
			awaited,
		});
		arrive(numbered(3, 8));
		await second.refresh();
		expect(second.store.getState().view?.revision).toBe(3);
		expect(onTheWay.size).toBe(0);
	});

	test("never takes the place of a newer version", async () => {
		await session.want(COMING);
		service.history = historyOf(4);
		await session.want({ revision: 4, follows: true });
		Object.assign(service.history.revisions[2] ?? {}, { publish: publish(8) });
		await session.refresh();
		expect(state()).toMatchObject({ view: { revision: 4 }, awaited: null });
	});

	test("is no longer waited for once the user picks a version", async () => {
		await session.want(COMING);
		await session.want({ revision: 1 });
		arrive(numbered(3, 8));
		await session.refresh();
		expect(state()).toMatchObject({ view: { revision: 1 }, awaited: null });
	});

	test("comes back on after private pages were off", async () => {
		service.isUnknown = true;
		await session.want(COMING);
		service.isUnknown = false;
		service.refusal = "disabled";
		await session.refresh();
		expect(state().phase).toBe("off");
		service.refusal = null;
		arrive(numbered(1, 8));
		await session.refresh();
		expect(state().view?.publish).toBe(publish(8));
	});

	test.each([
		["nothing from an older service", undefined, null],
		["nothing yet", copyOf(), null],
		[
			"a copy confirmed before the user asked",
			copyOf({ confirmedAt: NOW - 1 }),
			null,
		],
		["its copying", copyOf({ isCopying: true, code: "busy" }), "copying"],
		["a failure", copyOf({ code: "unreachable" }), "unreachable"],
		["a full disk", copyOf({ code: "storage-full" }), "full"],
		["a copy confirmed since", copyOf({ confirmedAt: NOW + 1 }), "unsent"],
	] as const)("a look that says %s", async (_, copy, wait) => {
		service.isUnknown = true;
		service.copy = copy;
		await session.want(COMING);
		await session.refresh();
		expect(waitOf(state())).toBe(wait);
	});
});

describe("stale answers", () => {
	test("an older open that answers last is dropped", async () => {
		const { open } = service;
		let letGo = () => {};
		service.open = async (choice) => {
			const answer = await open.call(service, choice);
			if (choice.revision === 1) {
				await new Promise<void>((resolve) => {
					letGo = resolve;
				});
			}
			return answer;
		};
		const first = session.show({ revision: 1 });
		await session.show({});
		letGo();
		await first;
		expect(shown()).toBe(2);
	});

	test("a read that started before a new choice changes nothing", async () => {
		await session.show({});
		const reading = session.refresh();
		service.refusal = null;
		await session.show({ revision: 1 });
		service.serving = false;
		await reading;
		expect(shown()).toBe(1);
	});

	test("a closed pane keeps nothing and takes no late answer", async () => {
		const opening = session.show({});
		session.stop();
		await opening;
		expect(state()).toMatchObject({ view: null, history: null });
		expect(new Set(service.released).size).toBe(1);
	});
});

describe("reads that answer in reverse", () => {
	/** Holds the first read's answer, as it was when asked, until let go. */
	const holdFirstRead = () => {
		const { read } = service;
		let letGo = () => {};
		let isFirst = true;
		service.read = async () => {
			const answer = await read.call(service);
			if (isFirst) {
				isFirst = false;
				await new Promise<void>((resolve) => {
					letGo = resolve;
				});
			}
			return answer;
		};
		return () => letGo();
	};

	test("an older list of versions doesn't replace a newer one", async () => {
		await session.show({});
		const letGo = holdFirstRead();
		const older = session.refresh();
		service.history = historyOf(3);
		service.ageS = 1;
		await session.refresh();
		letGo();
		await older;
		expect(state().history?.latest).toBe(3);
		expect(state().asOf).toBe(NOW - 1000);
		expect(newerRevision(state())).toBe(3);
	});

	test("an older success brings back neither the page nor its title once off", async () => {
		await session.show({});
		const letGo = holdFirstRead();
		const older = session.refresh();
		service.refusal = "disabled";
		await session.refresh();
		letGo();
		await older;
		expect(state()).toMatchObject({ phase: "off", view: null, history: null });
	});

	test("an older failure doesn't mark a newer look as failed", async () => {
		await session.show({});
		const letGo = holdFirstRead();
		service.refusal = "unreachable";
		const older = session.refresh();
		service.refusal = null;
		await session.refresh();
		letGo();
		await older;
		expect(state().checkFailed).toBe(false);
	});
});

describe("a pane that follows the newest keeps the version being read", () => {
	const publishThird = () => {
		service.history = historyOf(3);
	};
	const expectSecondWithNewer = () => {
		expect(shown()).toBe(2);
		expect(newerRevision(state())).toBe(3);
	};

	test("when its reader ends", async () => {
		await session.show({});
		publishThird();
		service.serving = false;
		await session.refresh();
		expect(state().view?.id).toBe("view-2");
		expectSecondWithNewer();
	});

	test("when it can't open for a while", async () => {
		await session.show({});
		publishThird();
		service.serving = false;
		const { open } = service;
		service.open = async () => no("corrupt");
		await session.refresh();
		expect(state().phase).toBe("failed");
		service.open = open;
		await session.retry();
		expectSecondWithNewer();
	});

	test("when private pages go off and on", async () => {
		await session.show({});
		service.refusal = "disabled";
		await session.refresh();
		publishThird();
		service.refusal = null;
		await session.refresh();
		expectSecondWithNewer();
	});

	test("and a queued publish reopens as itself, though a number is out", async () => {
		service.history = historyOf(0, [7]);
		await session.show({});
		service.history = historyOf(1, []);
		service.serving = false;
		await session.refresh();
		expect(service.calls.at(-1)).toBe(`open ${publish(7)}`);
		expect(state().view?.publish).toBe(publish(7));
		expect(newerRevision(state())).toBe(1);
	});
});

describe("a newer version that takes the page's place by itself", () => {
	const turnTo = (revision: number) =>
		session.want({ revision, follows: true }, { isUnasked: true });
	const replaced = () => state().replaced;

	test("names the one before it, and takes its scroll place", async () => {
		await session.show({});
		expect(replaced()).toBeNull();
		service.history = historyOf(3);
		await turnTo(3);
		expect(replaced()).toBe(2);
		expect(service.placesOf).toEqual([undefined, 2]);
		service.serving = false;
		await session.refresh();
		expect(replaced()).toBe(2);
	});

	test("names nothing once the user picks a version, or comes back from one", async () => {
		await session.show({});
		service.history = historyOf(3);
		await turnTo(3);
		await session.want({ revision: 2 });
		expect(shown()).toBe(2);
		expect(newerRevision(state())).toBeNull();
		expect(replaced()).toBeNull();
		await session.want({ revision: 3, follows: true });
		expect(replaced()).toBeNull();
		expect(service.placesOf.slice(2)).toEqual([undefined, undefined]);
	});

	test("names the one the user left it on before the app restarted", async () => {
		session = new LoadingAtOnce(service, REF, {
			lastShown: { revision: 1, follows: true },
		});
		await session.want({});
		expect(shown()).toBe(2);
		expect(replaced()).toBe(1);
	});

	test("leaves the user's page up when it can't open, and can be tried again", async () => {
		await session.show({});
		service.history = historyOf(3);
		await session.refresh();
		service.refusal = "corrupt";
		await turnTo(3);
		expect(state()).toMatchObject({ phase: "ready", isChecking: false });
		expect(shown()).toBe(2);
		service.refusal = null;
		await turnTo(3);
		expect(shown()).toBe(3);
	});
});

describe("a version that loads behind the one on screen", () => {
	let saved: (number | undefined)[];
	let runOut: () => void;
	const openSession = (isSeen = true) =>
		new FleetPageSession(service, REF, {
			now: () => NOW,
			onShown: ({ revision }) => saved.push(revision),
			wait: () => new Promise<void>((resolve) => (runOut = resolve)),
			isSeen,
		});
	const turnTo = async (revision: number) => {
		service.history = historyOf(revision);
		await session.want({ revision, follows: true }, { isUnasked: true });
	};
	beforeEach(async () => {
		saved = [];
		session = openSession();
		await session.show({});
	});

	test("isn't the shown one, or saved, until it has loaded", async () => {
		await turnTo(3);
		expect(state()).toMatchObject({
			view: { revision: 2 },
			pending: { id: "view-2" },
			replaced: null,
		});
		expect([saved, service.dropped]).toEqual([[2], []]);
		await session.arrived("view-2");
		expect(state()).toMatchObject({
			view: { revision: 3 },
			pending: null,
			replaced: 2,
		});
		expect([saved, service.dropped]).toEqual([[2, 3], ["view-1"]]);
	});

	test("is never the way back once a newer one overtook it", async () => {
		await turnTo(3);
		const late = session.arrived("view-2");
		await turnTo(4);
		await late;
		expect(shown()).toBe(2);
		await session.arrived("view-3");
		expect(shown()).toBe(4);
		expect(state().replaced).toBe(2);
		expect(service.placesOf).toEqual([undefined, 2, 2]);
		expect(service.dropped).toEqual(["view-2", "view-1"]);
	});

	test.each([
		[true, 3],
		[false, 2],
	])("whose frame never says so is looked for in the end (there: %s)", async (isThere, revision) => {
		await turnTo(3);
		service.isThere = isThere;
		runOut();
		await Bun.sleep(0);
		expect(shown()).toBe(revision);
		expect(state()).toMatchObject({ phase: "ready", pending: null });
	});

	test("leaves the user's page up when a request asked for it and it doesn't load", async () => {
		service.history = historyOf(2, [8]);
		const asked = { publish: publish(8), follows: true };
		await session.want(asked, { isRequested: true });
		service.isThere = false;
		await session.arrived("view-2");
		expect(state()).toMatchObject({
			phase: "ready",
			view: { revision: 2 },
			choice: { revision: 2, follows: true },
		});
	});

	test("says it failed when the user picked it and it doesn't load", async () => {
		await session.want({ revision: 1 });
		service.isThere = false;
		await session.arrived("view-2");
		expect(state()).toMatchObject({ phase: "failed", view: null });
	});

	test("gives back an answer that came too late", async () => {
		const { open } = service;
		const held = Promise.withResolvers<void>();
		service.open = async (choice) => {
			const answer = await open.call(service, choice);
			if (choice.revision === 3) await held.promise;
			return answer;
		};
		const third = turnTo(3);
		await turnTo(4);
		held.resolve();
		await third;
		expect(service.dropped).toEqual(["view-2"]);
		expect(state().pending?.revision).toBe(4);
	});

	test("takes over at once at the same address", async () => {
		await session.show({ revision: 2 });
		expect(state()).toMatchObject({ view: { id: "view-2" }, pending: null });
		expect(service.dropped).toEqual(["view-1"]);
	});

	test("isn't the way back when the user never had it on screen", async () => {
		saved = [];
		session = openSession(false);
		await session.show({});
		expect(saved).toEqual([]);
		service.history = historyOf(3);
		await session.look(true);
		await session.arrived(state().pending?.id ?? "");
		expect(saved).toEqual([3]);
		expect(state().replaced).toBeNull();
	});
});

describe("want", () => {
	test("asks once for the version on screen or on its way", async () => {
		const following = { revision: 2, follows: true };
		const first = session.want(following);
		await session.want(following);
		await first;
		await session.want(following);
		expect(service.calls).toEqual(["open 2"]);
		await session.want({ revision: 1 });
		expect(shown()).toBe(1);
	});
});

describe("missing, away and off", () => {
	test("a page that isn't here is pulled once, then shown as missing", async () => {
		service.history = historyOf(2);
		await session.show({ revision: 3 });
		expect(service.calls).toEqual(["open 3", "sync", "open 3"]);
		expect(state()).toMatchObject({ phase: "missing", view: null });
	});

	test("a pull that brings the page opens it", async () => {
		service.onSync = () => {
			service.history = historyOf(3);
		};
		await session.show({ revision: 3 });
		expect(shown()).toBe(3);
	});

	test("a failed look keeps the page and says so, until one works", async () => {
		await session.show({});
		service.refusal = "unreachable";
		await session.refresh();
		expect(state()).toMatchObject({ phase: "ready", checkFailed: true });
		expect(shown()).toBe(2);
		service.refusal = null;
		await session.check();
		expect(state()).toMatchObject({ checkFailed: false, isChecking: false });
	});

	const patient = (wait: (ms: number) => Promise<unknown>) =>
		new FleetPageSession(service, REF, { now: () => clock, wait });
	let clock = NOW;
	beforeEach(() => {
		clock = NOW;
	});

	test.each([
		"busy",
		"internal",
		"no-answer",
	])("a page that starts slowly (%s) stays loading until it opens", async (code) => {
		service.refusal = code;
		const phases: string[] = [];
		session = patient(async (ms) => {
			clock += ms;
			phases.push(state().phase);
			if (phases.length === 3) service.refusal = null;
		});
		await session.show({});
		expect(phases).toEqual(["loading", "loading", "loading"]);
		expect(state().phase).toBe("ready");
	});

	test("it says it failed after half a minute, then opens by itself", async () => {
		service.refusal = "internal";
		session = patient(async (ms) => {
			clock += ms;
		});
		await session.show({});
		expect(clock - NOW).toBe(30_000);
		expect(state().phase).toBe("failed");
		service.refusal = null;
		const { open } = service;
		service.open = async () => {
			expect(state().phase).toBe("failed");
			return no("internal");
		};
		await session.refresh();
		expect(state().phase).toBe("failed");
		service.open = open;
		await session.refresh();
		expect(state().phase).toBe("ready");
	});

	test("a pane closed while its page starts asks no more", async () => {
		service.refusal = "busy";
		session = patient(async () => session.stop());
		await session.show({});
		expect(service.calls).toEqual(["open newest"]);
		expect(state().phase).toBe("loading");
	});

	test("Try again recovers a page that couldn't open", async () => {
		service.refusal = "corrupt";
		await session.show({});
		expect(state().phase).toBe("failed");
		service.refusal = null;
		await session.retry();
		expect(shown()).toBe(2);
	});

	test("turned off, the page and its title go, and come back when it's on", async () => {
		await session.show({ revision: 1 });
		service.refusal = "disabled";
		await session.refresh();
		expect(state()).toMatchObject({
			phase: "off",
			view: null,
			history: null,
		});
		expect(service.released).toHaveLength(1);
		service.refusal = null;
		await session.refresh();
		expect(shown()).toBe(1);
	});

	test("a reader that ended is started again at the same version", async () => {
		await session.show({ revision: 1 });
		service.serving = false;
		await session.refresh();
		expect(state().view).toMatchObject({ id: "view-2", revision: 1 });
	});
});

describe("a reader that ended, while no look works", () => {
	beforeEach(async () => {
		await session.show({ revision: 1 });
		service.refusal = "corrupt";
		service.serving = false;
	});

	test("is started again at the same version", async () => {
		const { open } = service;
		service.open = (choice) => {
			service.refusal = null;
			return open.call(service, choice);
		};
		await session.refresh();
		expect(state()).toMatchObject({
			phase: "ready",
			view: { id: "view-2", revision: 1 },
			checkFailed: false,
		});
	});

	test("says it failed when it can't be, then opens by itself", async () => {
		await session.refresh();
		expect(state()).toMatchObject({ phase: "failed", view: null });
		service.refusal = null;
		await session.refresh();
		expect(state()).toMatchObject({ phase: "ready", view: { revision: 1 } });
	});
});

describe("looking often ends with", () => {
	beforeEach(async () => {
		await session.show({});
		expect(state().isFast).toBe(true);
	});

	test.each([
		"unreachable",
		"disabled",
	])("a failed look (%s), until one works", async (code) => {
		service.refusal = code;
		await session.refresh();
		expect(state().isFast).toBe(false);
		service.refusal = null;
		await session.refresh();
		expect(state().isFast).toBe(true);
	});

	test("a failed open", async () => {
		service.open = async () => no("corrupt");
		await session.show({ revision: 1 });
		expect(state()).toMatchObject({ phase: "failed", isFast: false });
		await session.refresh();
		expect(state()).toMatchObject({ phase: "failed", isFast: false });
	});
});

test("a copy is stale after three minutes, or when it was never confirmed", async () => {
	await session.show({});
	expect(isStaleCopy(state().asOf, NOW)).toBe(false);
	service.ageS = 181;
	await session.refresh();
	expect(isStaleCopy(state().asOf, NOW)).toBe(true);
	service.ageS = null;
	await session.refresh();
	expect(isStaleCopy(state().asOf, NOW)).toBe(true);
});
