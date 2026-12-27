import { beforeEach, describe, expect, test } from "bun:test";
import type {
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
	offeredRevision,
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
const no = (code: string) => ({ ok: false as const, code });

/** A service with one page, whose answers a test changes as it goes. */
class FakeService implements FleetPageClient {
	history = historyOf(2);
	ageS: number | null = 42;
	refusal: string | null = null;
	serving = true;
	calls: string[] = [];
	released: string[] = [];
	onSync = () => {};
	private views = 0;

	async read(): Promise<FleetPageLooked> {
		this.calls.push("read");
		const { history, ageS, serving } = this;
		if (this.refusal) return { ...no(this.refusal), serving };
		return { ok: true, value: { history, ageS, isFast: true }, serving };
	}

	async open({
		revision,
		publish: asked,
	}: FleetPageChoice): Promise<FleetPagesAnswer<FleetPageOpened>> {
		this.calls.push(`open ${asked ?? revision ?? "newest"}`);
		if (this.refusal) return no(this.refusal);
		const { history, ageS } = this;
		const number = asked ? null : (revision ?? history.latest);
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
					url: `http://127.0.0.1:1/versions/${number}/~t/`,
					revision: number,
					publish: asked ?? (number ? publish(number) : queued),
				},
			},
		};
	}

	async sync() {
		this.calls.push("sync");
		this.onSync();
		return { ok: true as const, value: null };
	}

	stay(): void {}

	release(paneId: string) {
		this.released.push(paneId);
	}

	loaded() {}
	shown() {}
}

let service: FakeService;
let session: FleetPageSession;
const state = () => session.store.getState();
const shown = () => state().view?.revision;

beforeEach(() => {
	service = new FakeService();
	session = new FleetPageSession(
		service,
		{ workspaceId: "demo", page: PAGE },
		() => NOW,
	);
});

describe("versions", () => {
	test("a newer version is offered, and never replaces the one being read", async () => {
		await session.show({});
		service.history = historyOf(3);
		await session.refresh();
		expect(shown()).toBe(2);
		expect(offeredRevision(state())).toBe(3);
		await session.show({});
		expect(shown()).toBe(3);
		expect(offeredRevision(state())).toBeNull();
	});

	test("an older version stays put and is offered nothing", async () => {
		await session.show({ revision: 1 });
		service.history = historyOf(3);
		await session.refresh();
		expect(shown()).toBe(1);
		expect(offeredRevision(state())).toBeNull();
	});

	test("a queued page is offered its number only once it has one", async () => {
		service.history = historyOf(0, [7, 8]);
		await session.show({});
		expect(state().view).toMatchObject({
			revision: null,
			publish: publish(8),
		});
		service.history = historyOf(1, [8]);
		await session.refresh();
		expect(offeredRevision(state())).toBeNull();
		service.history = historyOf(2);
		await session.refresh();
		expect(offeredRevision(state())).toBe(2);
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
		expect(offeredRevision(state())).toBe(3);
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
	const expectSecondWithOffer = () => {
		expect(shown()).toBe(2);
		expect(offeredRevision(state())).toBe(3);
	};

	test("when its reader ends", async () => {
		await session.show({});
		publishThird();
		service.serving = false;
		await session.refresh();
		expect(state().view?.id).toBe("view-2");
		expectSecondWithOffer();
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
		expectSecondWithOffer();
	});

	test("when private pages go off and on", async () => {
		await session.show({});
		service.refusal = "disabled";
		await session.refresh();
		publishThird();
		service.refusal = null;
		await session.refresh();
		expectSecondWithOffer();
	});

	test("and a queued publish reopens as itself, though a number is out", async () => {
		service.history = historyOf(0, [7]);
		await session.show({});
		service.history = historyOf(1, []);
		service.serving = false;
		await session.refresh();
		expect(service.calls.at(-1)).toBe(`open ${publish(7)}`);
		expect(state().view?.publish).toBe(publish(7));
		expect(offeredRevision(state())).toBe(1);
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
		new FleetPageSession(
			service,
			{ workspaceId: "demo", page: PAGE },
			() => clock,
			() => {},
			wait,
		);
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
