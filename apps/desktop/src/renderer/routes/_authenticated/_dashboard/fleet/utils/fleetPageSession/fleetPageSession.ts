import type {
	FleetPageCopy,
	FleetPageHistory,
	FleetPageLooked,
	FleetPageOpened,
	FleetPagesAnswer,
	FleetPageView,
} from "shared/types/fleet-pages";
import { createStore } from "zustand/vanilla";

const STALE_MS = 180_000;
/** How long a page that is still starting may take before the pane says it failed. */
const START_MS = 30_000;
const START_WAIT_MS = 1_000;
/** The longest a new version loads behind the one on screen. */
const LOAD_MS = 10_000;
/** A busy Mac's answers. Any other refusal would only repeat itself. */
const MAY_PASS = new Set(["busy", "internal", "no-answer"]);

interface PageRef {
	workspaceId: string;
	page: string;
}

export interface FleetPageClient {
	/** `awaits`: the publish the pane waits for. */
	read(
		input: PageRef & { viewId?: string; awaits?: string },
	): Promise<FleetPageLooked>;
	/** `placeOf`: the revision or publish whose scroll place it takes, with none of its own. */
	open(
		input: PageRef & {
			paneId: string;
			revision?: number;
			publish?: string;
			placeOf?: number | string;
		},
	): Promise<FleetPagesAnswer<FleetPageOpened>>;
	sync(): Promise<FleetPagesAnswer<null>>;
	release(paneId: string): void;
	/** Ends one page of a pane, which has another on screen. */
	drop(viewId: string): void;
	/** Scrolls a page to where it was read. False when it didn't load. */
	loaded(viewId: string): Promise<boolean>;
	/** `isAhead`: the page had loaded before the user clicked its tab. */
	shown(timing: { ms: number; isAhead: boolean }): void;
}

/**
 * The newest version, a numbered one, or a publish with no number yet.
 * `follows` turns to what's newer than the version it names.
 */
export type FleetPageChoice = {
	revision?: number;
	publish?: string;
	follows?: boolean;
};

export const followsNewest = ({
	revision,
	publish,
	follows,
}: FleetPageChoice): boolean =>
	follows ?? (revision === undefined && publish === undefined);

const isSameChoice = (a: FleetPageChoice, b: FleetPageChoice): boolean =>
	a.revision === b.revision &&
	a.publish === b.publish &&
	followsNewest(a) === followsNewest(b);

/** A publish whose files aren't on this Mac yet, and since when, in ms. */
interface AwaitedPublish {
	publish: string;
	since: number;
}

export interface FleetPageState {
	phase: "loading" | "ready" | "missing" | "failed" | "off";
	choice: FleetPageChoice;
	history: FleetPageHistory | null;
	/** The version on screen. */
	view: FleetPageView | null;
	/** The one that takes its place once it has loaded behind it. */
	pending: FleetPageView | null;
	/** The version the one on screen took the place of by itself. */
	replaced: number | null;
	awaited: AwaitedPublish | null;
	/** Null until a look says. */
	copy: FleetPageCopy | null;
	/** When this Mac's copy was last confirmed, in ms; null for never. */
	asOf: number | null;
	/** The last look for a newer version failed. */
	checkFailed: boolean;
	isChecking: boolean;
	/** As the last answer said; false after a failed one. */
	isFast: boolean;
}

const shownChoice = (
	view: FleetPageView,
	choice: FleetPageChoice,
): FleetPageChoice => ({
	...(view.revision === null
		? { publish: view.publish }
		: { revision: view.revision }),
	follows: followsNewest(choice),
});

const START: FleetPageState = {
	phase: "loading",
	choice: {},
	history: null,
	view: null,
	pending: null,
	replaced: null,
	awaited: null,
	copy: null,
	asOf: null,
	checkFailed: false,
	isChecking: false,
	isFast: false,
};

const numberOf = (
	{ revisions }: FleetPageHistory,
	publish: string | undefined,
): number | null =>
	revisions.find((r) => r.publish === publish)?.revision ?? null;

/** The version to turn to from the one on screen, when the pane follows the newest. */
export function newerRevision({
	choice,
	history,
	view,
}: FleetPageState): number | null {
	if (!history || !view || history.latest === null) return null;
	if (!followsNewest(choice)) return null;
	if (view.revision === null) {
		const isQueued = history.queued.some((q) => q.publish === view.publish);
		return isQueued ? null : history.latest;
	}
	return history.latest > view.revision ? history.latest : null;
}

export type FleetPageWait = "copying" | "full" | "unreachable" | "unsent";

/** Why a page isn't here yet. Null when it's here, or nothing says why. */
export function waitOf({
	awaited,
	copy,
}: Pick<FleetPageState, "awaited" | "copy">): FleetPageWait | null {
	if (!awaited || !copy) return null;
	if (copy.isCopying) return "copying";
	if (copy.code === "storage-full") return "full";
	if (copy.code !== null) return "unreachable";
	return (copy.confirmedAt ?? 0) > awaited.since ? "unsent" : null;
}

export const isStaleCopy = (asOf: number | null, now: number): boolean =>
	asOf === null || now - asOf > STALE_MS;

interface FleetPageSessionOptions {
	now?: () => number;
	/** The version the user has on screen, for the pane to save. */
	onShown?: (choice: FleetPageChoice) => void;
	wait?: (ms: number) => Promise<unknown>;
	/** What the user last had on screen here, before this session too. */
	lastShown?: FleetPageChoice | null;
	/** False for a page in a tab the user hasn't opened, until `look`. */
	isSeen?: boolean;
	/** By workspace and page, what the next session of a page waits for too. */
	onTheWay?: Map<string, AwaitedPublish>;
}

/**
 * One private page on screen. The page's title and address live here, in
 * memory, and never in the pane's saved data.
 */
export class FleetPageSession {
	/** Main keeps one page per id, so a remounted pane never ends its successor. */
	private readonly id = crypto.randomUUID();
	private turn = 0;
	private readsAsked = 0;
	private readsAnswered = 0;
	/** Until the version it opens is on screen, or won't be. */
	private isOpening = false;
	private wants = 0;
	/** The turn of a switch the user didn't ask for. */
	private unaskedTurn = 0;
	private readonly now: () => number;
	private readonly onShown: (choice: FleetPageChoice) => void;
	private readonly wait: (ms: number) => Promise<unknown>;
	private lastShown: FleetPageChoice | null;
	private isSeen: boolean;
	private readonly onTheWay: Map<string, AwaitedPublish>;
	readonly store = createStore<FleetPageState>(() => START);

	constructor(
		private readonly client: FleetPageClient,
		private readonly ref: PageRef,
		{
			now = Date.now,
			onShown = () => {},
			wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
			lastShown = null,
			isSeen = true,
			onTheWay = new Map(),
		}: FleetPageSessionOptions = {},
	) {
		this.now = now;
		this.onShown = onShown;
		this.wait = wait;
		this.lastShown = lastShown;
		this.isSeen = isSeen;
		this.onTheWay = onTheWay;
	}

	/**
	 * Shows a choice, unless it's the one on screen or on its way. `isRequested`:
	 * an agent's page request asked for it, and not the user.
	 */
	async want(
		choice: FleetPageChoice,
		{ isUnasked = false, isRequested = false } = {},
	): Promise<void> {
		const asked = ++this.wants;
		if (this.isShown(choice)) return;
		const isQueued = this.store.getState().view?.revision === null;
		const isNumbered = choice.revision !== undefined && followsNewest(choice);
		if (isQueued && isNumbered && !isUnasked) {
			// It may be the number the publish on screen just got.
			await this.refresh();
			if (asked !== this.wants || this.isShown(choice)) return;
		}
		await this.show(choice, { isUnasked: isUnasked || isRequested });
	}

	/** On screen or on its way. */
	private isShown(choice: FleetPageChoice): boolean {
		const { view, choice: last } = this.store.getState();
		if (!view && !this.isOpening) return false;
		if (!view || this.isOpening) return isSameChoice(choice, last);
		const { revision, publish } = choice;
		// The newest number is older than a publish that waits for one.
		const isNewest =
			view.revision === null && revision === undefined && publish === undefined;
		const isInView = isNewest || publish === view.publish;
		return isSameChoice(isInView ? shownChoice(view, choice) : choice, last);
	}

	/** The newest call wins: an answer to an older one is dropped. */
	async show(
		choice: FleetPageChoice,
		{ isUnasked = false } = {},
	): Promise<void> {
		const turn = this.begin(choice);
		if (isUnasked) this.unaskedTurn = turn;
		let opened = await this.openPatiently(choice, turn);
		if (turn !== this.turn) return;
		if (!opened.ok && opened.code === "not-found") {
			if (this.store.getState().awaited) return this.waitForFiles();
			await this.client.sync();
			if (turn !== this.turn) return;
			opened = await this.openPatiently(choice, turn);
			if (turn !== this.turn) return;
		}
		this.settle(opened);
	}

	/** Pulls from the other Macs, then opens the same choice again. */
	async retry(): Promise<void> {
		const { choice } = this.store.getState();
		const turn = this.begin(choice);
		await this.pull();
		if (turn !== this.turn) return;
		const opened = await this.openPatiently(choice, turn);
		if (turn === this.turn) this.settle(opened);
	}

	/** One look behind a message, which stays up unless the page opens. */
	private async recover(choice: FleetPageChoice): Promise<void> {
		this.isOpening = true;
		const turn = ++this.turn;
		const opened = await this.open(choice, turn);
		if (turn === this.turn) this.settle(opened);
	}

	/** Pulls from the other Macs and looks again, keeping the page on screen. */
	async check(): Promise<void> {
		if (this.isOpening) return;
		const { turn } = this;
		this.store.setState({ isChecking: true });
		await this.pull();
		if (turn !== this.turn) return;
		await this.refresh();
		if (turn === this.turn) this.store.setState({ isChecking: false });
	}

	/**
	 * The user's first look at a page that loaded out of sight. `wantsNewest`: the user's tab
	 * named no version, so one published since takes its place.
	 */
	async look(wantsNewest: boolean): Promise<void> {
		this.isSeen = true;
		// Still opening: what opens is the newest, and is saved once it shows.
		if (this.isOpening) return;
		if (wantsNewest) {
			await this.refresh();
			const newer = newerRevision(this.store.getState());
			if (newer !== null) {
				return this.want(
					{ revision: newer, follows: true },
					{ isUnasked: true },
				);
			}
		}
		const { view, choice } = this.store.getState();
		if (view) this.noteShown(choice);
	}

	/** A page's frame has loaded, or has had long enough to. */
	async arrived(viewId: string): Promise<void> {
		const { view, pending } = this.store.getState();
		if (viewId !== view?.id && viewId !== pending?.id) return;
		const isThere = await this.client.loaded(viewId);
		const next = this.store.getState().pending;
		if (next?.id !== viewId) return;
		if (isThere) {
			this.commit(next);
			return;
		}
		this.dropPending();
		this.settle({ ok: false, code: "internal" });
	}

	async refresh(): Promise<void> {
		if (this.isOpening) return;
		const { turn } = this;
		const asked = ++this.readsAsked;
		const { view, phase, awaited } = this.store.getState();
		const read = await this.client.read({
			...this.ref,
			viewId: view?.id,
			awaits: awaited?.publish,
		});
		// A read asked later has answered: this one is older news.
		if (turn !== this.turn || asked < this.readsAnswered) return;
		this.readsAnswered = asked;
		this.store.setState({ copy: read.copy ?? null });
		if (!read.ok) {
			if (read.code === "disabled") return this.fail("off");
			this.store.setState({ isFast: false, checkFailed: view !== null });
			if (view && !read.serving) await this.show(this.store.getState().choice);
			return;
		}
		const { history, ageS, isFast } = read.value;
		this.store.setState({
			history,
			isFast,
			asOf: this.asOf(ageS),
			checkFailed: false,
		});
		this.adoptNumber(history);
		if (awaited && phase !== "off" && phase !== "failed") {
			const isTaken = await this.showAwaited(history, awaited.publish);
			if (isTaken) return;
		}
		const { choice } = this.store.getState();
		if (view ? !read.serving : phase === "off") await this.show(choice);
		else if (phase === "missing" || phase === "failed") {
			await this.recover(choice);
		}
	}

	stop(): void {
		this.turn += 1;
		this.wants += 1;
		this.isOpening = false;
		this.client.release(this.id);
		this.store.setState(START, true);
	}

	/** A page on its way comes by itself, and a pull would only hold it up. */
	private async pull(): Promise<void> {
		if (!this.store.getState().awaited) await this.client.sync();
	}

	private get pageKey(): string {
		return `${this.ref.workspaceId}/${this.ref.page}`;
	}

	private setAwaited(awaited: AwaitedPublish | null): void {
		if (awaited) this.onTheWay.set(this.pageKey, awaited);
		else this.onTheWay.delete(this.pageKey);
		this.store.setState({ awaited });
	}

	private isAwaiting({ publish, ...choice }: FleetPageChoice): boolean {
		const awaited = this.onTheWay.get(this.pageKey);
		return (
			publish !== undefined &&
			publish === awaited?.publish &&
			followsNewest({ publish, ...choice })
		);
	}

	/** Keeps what's on screen, or the loading state, until a look finds the files. */
	private waitForFiles(): void {
		this.isOpening = false;
		const { view, choice } = this.store.getState();
		if (!view) {
			this.store.setState({ phase: "loading", isChecking: false });
			return;
		}
		const shown = shownChoice(view, choice);
		this.store.setState({ choice: shown, isChecking: false });
		this.noteShown(shown);
	}

	/** Turns to the publish the user waits for once it's here. False while it isn't. */
	private async showAwaited(
		history: FleetPageHistory,
		publish: string,
	): Promise<boolean> {
		const { view } = this.store.getState();
		const revision = numberOf(history, publish);
		const isQueued = history.queued.some((q) => q.publish === publish);
		const isHere = revision !== null || isQueued;
		if (view && !isHere) return false;
		if (revision !== null && (view?.revision ?? 0) > revision) {
			this.setAwaited(null);
			return false;
		}
		const named = revision === null ? { publish } : { revision };
		await this.show({ ...named, follows: true }, { isUnasked: true });
		return true;
	}

	private begin(choice: FleetPageChoice): number {
		this.isOpening = true;
		this.dropPending();
		const { view } = this.store.getState();
		const isDropped =
			!followsNewest(choice) ||
			(choice.publish !== undefined && !this.isAwaiting(choice));
		this.store.setState({
			choice,
			phase: view ? "ready" : "loading",
			isChecking: true,
		});
		this.setAwaited(
			isDropped ? null : (this.onTheWay.get(this.pageKey) ?? null),
		);
		this.turn += 1;
		return this.turn;
	}

	/** Asks again while a busy Mac is why it didn't open. */
	private async openPatiently(choice: FleetPageChoice, turn: number) {
		const giveUpAt = this.now() + START_MS;
		for (;;) {
			const opened = await this.open(choice, turn);
			if (opened.ok || !MAY_PASS.has(opened.code)) return opened;
			const isOver = () => turn !== this.turn;
			if (isOver() || this.now() >= giveUpAt) return opened;
			await this.wait(START_WAIT_MS);
			if (isOver()) return opened;
		}
	}

	private async open(choice: FleetPageChoice, turn: number) {
		const { id: paneId, ref } = this;
		const { revision, publish } = choice;
		const asked = { ...ref, paneId, placeOf: this.replacedBy(choice) };
		let opened = await this.client.open({ ...asked, revision, publish });
		const isGone = !opened.ok && opened.code === "not-found";
		if (isGone && publish !== undefined && followsNewest(choice)) {
			if (turn !== this.turn) return opened;
			if (!this.isAwaiting(choice)) {
				this.setAwaited({ publish, since: this.now() });
			}
			if (this.store.getState().view) return opened;
			opened = await this.client.open(asked);
		}
		if (opened.ok && turn !== this.turn) this.client.drop(opened.value.view.id);
		return opened;
	}

	/** The version a choice takes off the screen when the user picked neither. */
	private replacedBy(choice: FleetPageChoice): number | string | undefined {
		const last = this.lastShown;
		if (!last || !followsNewest(last) || !followsNewest(choice)) return;
		return last.revision ?? last.publish;
	}

	/** Gives the publish on screen the number it now has. The view stays as it is. */
	private adoptNumber(history: FleetPageHistory): void {
		const { view, choice } = this.store.getState();
		if (view?.revision !== null) return;
		const revision = numberOf(history, view.publish);
		if (revision === null) return;
		const named = (last: FleetPageChoice): FleetPageChoice =>
			last.publish === view.publish
				? { revision, follows: followsNewest(last) }
				: last;
		this.store.setState({ view: { ...view, revision }, choice: named(choice) });
		if (this.lastShown?.publish !== view.publish) return;
		const last = named(this.lastShown);
		// Saved now, it would ask for this one again over the one that opens.
		if (this.isOpening) this.lastShown = last;
		else this.noteShown(last);
	}

	private settle(opened: FleetPagesAnswer<FleetPageOpened>): void {
		if (!opened.ok) {
			this.isOpening = false;
			const { code } = opened;
			const last = this.store.getState();
			if (code === "not-found" && last.awaited) {
				this.waitForFiles();
				return;
			}
			// The page the user's reading outlives a switch the user didn't ask for.
			const isUnasked = this.unaskedTurn === this.turn;
			if (last.view && isUnasked && code !== "disabled") {
				const choice = shownChoice(last.view, last.choice);
				this.store.setState({ choice, isChecking: false });
				this.noteShown(choice);
				return;
			}
			this.fail(
				code === "disabled"
					? "off"
					: code === "not-found"
						? "missing"
						: "failed",
			);
			return;
		}
		const { history, view, ageS, isFast } = opened.value;
		this.store.setState({
			history,
			isFast,
			asOf: this.asOf(ageS),
			checkFailed: false,
		});
		this.adoptNumber(history);
		const { view: last } = this.store.getState();
		// Main finds a frame by its address, so two never share one.
		if (!last || last.url === view.url) {
			this.commit(view);
			return;
		}
		this.store.setState({ pending: view });
		void this.wait(LOAD_MS).then(() => {
			const isLate = this.store.getState().pending?.id === view.id;
			if (isLate) void this.arrived(view.id);
		});
	}

	/** Puts a version on screen, in the last one's place. */
	private commit(view: FleetPageView): void {
		this.isOpening = false;
		// From here the choice names what's on screen, so a reader that ends, a
		// retry or a switch back on returns to it and never to a newer one.
		const {
			choice: wanted,
			history,
			view: last,
			awaited,
		} = this.store.getState();
		const choice = shownChoice(view, wanted);
		const { lastShown } = this;
		const isSameVersion =
			lastShown?.publish === undefined
				? lastShown?.revision === choice.revision
				: lastShown.publish === view.publish;
		const before = this.replacedBy(choice);
		this.store.setState({
			phase: "ready",
			choice,
			view,
			pending: null,
			...(!isSameVersion && {
				replaced:
					typeof before === "string"
						? history && numberOf(history, before)
						: (before ?? null),
			}),
			isChecking: false,
		});
		if (view.publish === awaited?.publish) this.setAwaited(null);
		if (last) this.client.drop(last.id);
		this.noteShown(choice);
	}

	private noteShown(choice: FleetPageChoice): void {
		if (!this.isSeen) return;
		this.lastShown = choice;
		this.onShown(choice);
	}

	private dropPending(): void {
		const { pending } = this.store.getState();
		if (!pending) return;
		this.client.drop(pending.id);
		this.store.setState({ pending: null });
	}

	/** Off also forgets the title and versions. */
	private fail(phase: "off" | "missing" | "failed"): void {
		this.client.release(this.id);
		this.store.setState({
			phase,
			view: null,
			pending: null,
			isFast: false,
			checkFailed: false,
			isChecking: false,
			...(phase === "off" && { history: null }),
		});
	}

	private asOf(ageS: number | null): number | null {
		return ageS === null ? null : this.now() - ageS * 1000;
	}
}

/** A pane's session ends when the user turns to another workspace; this lasts. */
export const pagesOnTheWay = new Map<string, AwaitedPublish>();

/** The session of each private page pane on screen, by pane id, for its title. */
export const fleetPageSessions = createStore<Record<string, FleetPageSession>>(
	() => ({}),
);
