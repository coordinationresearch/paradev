import type {
	FleetPageHistory,
	FleetPageOpened,
	FleetPageRead,
	FleetPagesAnswer,
	FleetPageView,
} from "shared/types/fleet-pages";
import { createStore } from "zustand/vanilla";

const STALE_MS = 180_000;
/** How long a page that is still starting may take before the pane says it failed. */
const START_MS = 30_000;
const START_WAIT_MS = 1_000;
/** A busy Mac's answers. Any other refusal would only repeat itself. */
const MAY_PASS = new Set(["busy", "internal", "no-answer"]);

interface PageRef {
	workspaceId: string;
	page: string;
}

export interface FleetPageClient {
	read(
		input: PageRef & { viewId?: string },
	): Promise<FleetPagesAnswer<FleetPageRead>>;
	open(
		input: PageRef & { paneId: string; revision?: number; publish?: string },
	): Promise<FleetPagesAnswer<FleetPageOpened>>;
	sync(): Promise<FleetPagesAnswer<null>>;
	release(paneId: string): void;
	loaded(viewId: string): void;
}

/**
 * The newest version, a numbered one, or a publish with no number yet.
 * `follows` keeps offering what's newer than the version it names.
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

export interface FleetPageState {
	phase: "loading" | "ready" | "missing" | "failed" | "off";
	choice: FleetPageChoice;
	history: FleetPageHistory | null;
	view: FleetPageView | null;
	/** When this Mac's copy was last confirmed, in ms; null for never. */
	asOf: number | null;
	/** The last look for a newer version failed. */
	checkFailed: boolean;
	isChecking: boolean;
}

const START: FleetPageState = {
	phase: "loading",
	choice: {},
	history: null,
	view: null,
	asOf: null,
	checkFailed: false,
	isChecking: false,
};

/** The version to offer over the one on screen, when the pane follows the newest. */
export function offeredRevision({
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

export const isStaleCopy = (asOf: number | null, now: number): boolean =>
	asOf === null || now - asOf > STALE_MS;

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
	private isOpening = false;
	readonly store = createStore<FleetPageState>(() => START);

	constructor(
		private readonly client: FleetPageClient,
		private readonly ref: PageRef,
		private readonly now: () => number = Date.now,
		/** The version now on screen, for the pane to save. */
		private readonly onShown: (choice: FleetPageChoice) => void = () => {},
		private readonly wait: (ms: number) => Promise<unknown> = (ms) =>
			new Promise((resolve) => setTimeout(resolve, ms)),
	) {}

	/** Shows a choice, unless it's the one on screen or on its way. */
	async want(choice: FleetPageChoice): Promise<void> {
		const { view, choice: last } = this.store.getState();
		if ((view || this.isOpening) && isSameChoice(choice, last)) return;
		await this.show(choice);
	}

	/** The newest call wins: an answer to an older one is dropped. */
	async show(choice: FleetPageChoice): Promise<void> {
		const turn = this.begin(choice);
		let opened = await this.openPatiently(choice, turn);
		if (turn !== this.turn) return;
		if (!opened.ok && opened.code === "not-found") {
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
		await this.client.sync();
		if (turn !== this.turn) return;
		const opened = await this.openPatiently(choice, turn);
		if (turn === this.turn) this.settle(opened);
	}

	/** One look behind a message, which stays up unless the page opens. */
	private async recover(choice: FleetPageChoice): Promise<void> {
		this.isOpening = true;
		const turn = ++this.turn;
		const opened = await this.open(choice);
		if (turn === this.turn) this.settle(opened);
	}

	/** Pulls from the other Macs and looks again, keeping the page on screen. */
	async check(): Promise<void> {
		if (this.isOpening) return;
		const { turn } = this;
		this.store.setState({ isChecking: true });
		await this.client.sync();
		if (turn !== this.turn) return;
		await this.refresh();
		if (turn === this.turn) this.store.setState({ isChecking: false });
	}

	/**
	 * The user's first look at a page that loaded out of sight. `wantsNewest`: the user's tab
	 * named no version, so one published since takes its place.
	 */
	async look(wantsNewest: boolean): Promise<void> {
		// Still opening: what opens is the newest, and is saved as it settles.
		if (this.isOpening) return;
		if (wantsNewest) {
			await this.refresh();
			const newer = offeredRevision(this.store.getState());
			if (newer !== null) {
				return this.want({ revision: newer, follows: true });
			}
		}
		const { view, choice } = this.store.getState();
		if (view) this.onShown(choice);
	}

	async refresh(): Promise<void> {
		if (this.isOpening) return;
		const { turn } = this;
		const asked = ++this.readsAsked;
		const { view, phase, choice } = this.store.getState();
		const read = await this.client.read({ ...this.ref, viewId: view?.id });
		// A read asked later has answered: this one is older news.
		if (turn !== this.turn || asked < this.readsAnswered) return;
		this.readsAnswered = asked;
		if (!read.ok) {
			if (read.code === "disabled") this.fail("off");
			else this.store.setState({ checkFailed: view !== null });
			return;
		}
		const { history, ageS, serving } = read.value;
		this.store.setState({
			history,
			asOf: this.asOf(ageS),
			checkFailed: false,
		});
		if (view ? !serving : phase === "off") await this.show(choice);
		else if (phase === "missing" || phase === "failed") {
			await this.recover(choice);
		}
	}

	stop(): void {
		this.turn += 1;
		this.isOpening = false;
		this.client.release(this.id);
		this.store.setState(START, true);
	}

	private begin(choice: FleetPageChoice): number {
		this.isOpening = true;
		const { view } = this.store.getState();
		this.store.setState({
			choice,
			phase: view ? "ready" : "loading",
			isChecking: true,
		});
		this.turn += 1;
		return this.turn;
	}

	/** Asks again while a busy Mac is why it didn't open. */
	private async openPatiently(choice: FleetPageChoice, turn: number) {
		const giveUpAt = this.now() + START_MS;
		for (;;) {
			const opened = await this.open(choice);
			if (opened.ok || !MAY_PASS.has(opened.code)) return opened;
			if (turn !== this.turn || this.now() >= giveUpAt) return opened;
			await this.wait(START_WAIT_MS);
			if (turn !== this.turn) return opened;
		}
	}

	private open({ revision, publish }: FleetPageChoice) {
		const { id: paneId, ref } = this;
		return this.client.open({ ...ref, revision, publish, paneId });
	}

	private settle(opened: FleetPagesAnswer<FleetPageOpened>): void {
		this.isOpening = false;
		if (!opened.ok) {
			const { code } = opened;
			this.client.release(this.id);
			this.fail(
				code === "disabled"
					? "off"
					: code === "not-found"
						? "missing"
						: "failed",
			);
			return;
		}
		const { history, view, ageS } = opened.value;
		// From here the choice names what's on screen, so a reader that ends, a
		// retry or a switch back on returns to it and never to a newer one.
		const choice: FleetPageChoice = {
			...(view.revision === null
				? { publish: view.publish }
				: { revision: view.revision }),
			follows: followsNewest(this.store.getState().choice),
		};
		this.store.setState({
			phase: "ready",
			choice,
			history,
			view,
			asOf: this.asOf(ageS),
			checkFailed: false,
			isChecking: false,
		});
		this.onShown(choice);
	}

	/** Off also forgets the title and versions. */
	private fail(phase: "off" | "missing" | "failed"): void {
		this.store.setState({
			phase,
			view: null,
			checkFailed: false,
			isChecking: false,
			...(phase === "off" && { history: null }),
		});
	}

	private asOf(ageS: number | null): number | null {
		return ageS === null ? null : this.now() - ageS * 1000;
	}
}

/** The session of each private page pane on screen, by pane id, for its title. */
export const fleetPageSessions = createStore<Record<string, FleetPageSession>>(
	() => ({}),
);
