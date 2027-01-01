import type {
	FleetPageChange,
	FleetPageChoices,
	FleetPageStorageAnswer,
	FleetPageStorageCode,
	FleetPageStorageReply,
	FleetPageValue,
} from "shared/types/fleet-pages";
import { createStore } from "zustand/vanilla";
import type { StorageRequest } from "../readStorageRequest";

/** Calls that may wait their turn; a page that asks faster is refused. */
const MAX_QUEUED = 100;
/** How long the bar says what a press did. */
const OUTCOME_MS = 4_000;

export interface FleetPageChoicesClient {
	choices(viewId: string): Promise<FleetPageStorageAnswer<FleetPageChoices>>;
	saveChoice(
		input: FleetPageChange & { viewId: string; change: string },
	): Promise<FleetPageStorageAnswer<null>>;
	sendChoices(input: {
		viewId: string;
		send: string;
		changes: FleetPageChange[];
	}): Promise<FleetPageStorageAnswer<{ delivered: boolean }>>;
}

/** How long the list has to stay the same before it can be sent. */
export const SETTLE_MS = 500;
/** Three saves at the service's own limit. A page that never answers is given up on by then. */
const PRESS_MS = 30_000;

export interface PageChoicesState {
	/** What differs from the user's last Send. */
	changes: FleetPageChange[];
	/** A session waits for the user's press. */
	isWaiting: boolean;
	/** Writes that wait on this Mac. */
	unsent: number;
	isSending: boolean;
	/** What the user's last press did. */
	outcome: "sent" | "saved" | null;
	/** Why the page's last change wasn't saved, or `send` for the user's press. */
	error: FleetPageStorageCode | "send" | null;
}

export const NO_CHOICES: PageChoicesState = {
	changes: [],
	isWaiting: false,
	unsent: 0,
	isSending: false,
	outcome: null,
	error: null,
};

type Post = (reply: FleetPageStorageReply) => void;

const toPage = ({ key, json, updatedAt }: FleetPageValue) => ({
	key,
	value: JSON.parse(json) as unknown,
	updatedAt,
});

const isSame = (a: FleetPageChange, b: FleetPageChange) =>
	a.key === b.key && a.json === b.json;
const isSameList = (a: FleetPageChange[], b: FleetPageChange[]) =>
	JSON.stringify(a) === JSON.stringify(b);

/**
 * The saved values of the page on screen. The page reads and writes them one
 * call at a time. Only the bar can send, and only the list it's given.
 */
export class PageChoices {
	readonly store = createStore<PageChoicesState>(() => NO_CHOICES);
	private last: Promise<unknown> = Promise.resolve();
	private queued = 0;
	/** The read at the end of the queue, for whoever asks before the next write. */
	private reading: Promise<FleetPageStorageAnswer<FleetPageChoices>> | null =
		null;
	private post: Post | null = null;
	/** Counts the page's loads: an answer to an earlier one is dropped. */
	private document = 0;
	/** What the page was last told, or wrote. */
	private known = new Map<string, string>();
	private lastTry: { changes: string; send: string } | null = null;
	private outcomeTimer: ReturnType<typeof setTimeout> | undefined;
	private isOutcomeOver = false;
	/** Counts the sends that worked: a read begun before one lists what it sent. */
	private delivered = 0;
	/** The user's press of Send's shortcut, until the list is sent or the press is over. */
	private pressed: {
		/** The page has the press, and has saved what it saves for one. */
		isHeard: boolean;
		/** The user clicked or typed in the page since. */
		isActed: boolean;
		timer?: ReturnType<typeof setTimeout>;
		expiry: ReturnType<typeof setTimeout>;
	} | null = null;
	private calls = 0;
	/** Keys whose newest save hasn't landed, with that save's number. */
	private unsaved = new Map<string, number>();
	/** The page saved something since `changes` was read. */
	private isBehind = false;

	constructor(
		private readonly client: FleetPageChoicesClient,
		private readonly viewId: string,
		private readonly outcomeMs = OUTCOME_MS,
		private readonly settleMs = SETTLE_MS,
	) {}

	stop(): void {
		this.document += 1;
		this.post = null;
		this.endPress();
		clearTimeout(this.outcomeTimer);
	}

	/** Answers the page. */
	async hear(request: StorageRequest, post: Post): Promise<void> {
		if (request.op === "ready") {
			this.document += 1;
			this.post = null;
			this.endPress();
			this.unsaved.clear();
		}
		const { document } = this;
		const reply = await this.answer(request);
		if (document !== this.document) return;
		post(reply);
		// The page may save again now that it has its answer.
		this.settle();
		if (request.op === "ready" && "ok" in reply && reply.ok) this.post = post;
	}

	/** Looks for what another Mac, or a session, changed. */
	refresh(): Promise<FleetPageStorageAnswer<FleetPageChoices>> {
		if (this.reading) return this.reading;
		const reading = this.inTurn(() => this.read()).finally(() => {
			if (this.reading === reading) this.reading = null;
		});
		this.reading = reading;
		return reading;
	}

	/**
	 * The user pressed Send's shortcut in the page. What the page saves from here until
	 * the user does something else there is part of it.
	 */
	press(): void {
		this.endPress();
		const expiry = setTimeout(() => this.endPress(), PRESS_MS);
		this.pressed = { isHeard: false, isActed: false, expiry };
		if (this.isBehind) void this.refresh();
	}

	heard(): void {
		if (!this.pressed) return;
		this.pressed.isHeard = true;
		this.settle();
	}

	acted(): void {
		if (this.pressed) this.pressed.isActed = true;
	}

	endPress(): void {
		clearTimeout(this.pressed?.timer);
		clearTimeout(this.pressed?.expiry);
		this.pressed = null;
	}

	/** Starts the wait for a list that holds still over again. */
	private settle(): void {
		if (!this.pressed?.isHeard) return;
		clearTimeout(this.pressed.timer);
		this.pressed.timer = setTimeout(() => this.deliver(), this.settleMs);
	}

	private deliver(): void {
		const { changes, isSending } = this.store.getState();
		if (this.queued > 0 || isSending) {
			this.settle();
			return;
		}
		this.endPress();
		// A value that wasn't saved would go as it was before.
		if (this.unsaved.size > 0) {
			this.store.setState(({ error }) => ({ error: error ?? "unavailable" }));
		} else if (!this.isBehind) void this.send(changes);
	}

	/** Delivers the list that was on screen, whatever the page has saved since. */
	async send(changes: FleetPageChange[]): Promise<void> {
		if (this.store.getState().isSending || changes.length === 0) return;
		this.endPress();
		this.store.setState({ isSending: true, outcome: null, error: null });
		const list = JSON.stringify(changes);
		if (this.lastTry?.changes !== list) {
			this.lastTry = { changes: list, send: crypto.randomUUID() };
		}
		const { viewId } = this;
		const { send } = this.lastTry;
		const answer = await this.client.sendChoices({ viewId, send, changes });
		if (!answer.ok) {
			this.store.setState({ isSending: false, error: "send" });
			return;
		}
		this.lastTry = null;
		this.delivered += 1;
		this.reading = null;
		this.store.setState((state) => ({
			isSending: false,
			outcome: answer.value.delivered ? "sent" : "saved",
			changes: state.changes.filter(
				(change) => !changes.some((sent) => isSame(sent, change)),
			),
		}));
		this.isOutcomeOver = false;
		clearTimeout(this.outcomeTimer);
		this.outcomeTimer = setTimeout(() => {
			this.isOutcomeOver = true;
			this.endOutcome();
		}, this.outcomeMs);
		await this.refresh();
	}

	/** What waits on this Mac keeps the bar up until it has gone. */
	private endOutcome(): void {
		const { unsent, changes } = this.store.getState();
		if (changes.length > 0 || (this.isOutcomeOver && unsent === 0)) {
			this.store.setState({ outcome: null });
		}
	}

	private inTurn<T>(job: () => Promise<T>): Promise<T> {
		this.queued += 1;
		const done = this.last.then(job).finally(() => {
			this.queued -= 1;
		});
		this.last = done.catch(() => {});
		return done;
	}

	private async answer(
		request: StorageRequest,
	): Promise<FleetPageStorageReply> {
		const { id } = request;
		const refuse = (code: FleetPageStorageCode): FleetPageStorageReply => ({
			id,
			ok: false,
			error: { code, message: `${code}: the page's call was refused` },
		});
		const call = ++this.calls;
		if ("key" in request && request.key !== undefined) {
			if (this.pressed?.isActed) this.endPress();
			this.unsaved.set(request.key, call);
		}
		if (request.op === "refused") {
			this.store.setState({ error: request.code });
			return refuse(request.code);
		}
		if (this.queued >= MAX_QUEUED) {
			this.store.setState({ error: "rate_limited" });
			return refuse("rate_limited");
		}
		if (request.op === "save") {
			const { key, json } = request;
			this.reading = null;
			this.isBehind = true;
			const saved = await this.inTurn(() => this.save(key, json, call));
			return saved.ok ? { id, ok: true, writable: true } : refuse(saved.code);
		}
		const { document } = this;
		const read = await this.refresh();
		if (!read.ok) return refuse(read.code);
		const { writable, values } = read.value;
		if (document === this.document) this.learn(values);
		return { id, ok: true, writable, values: values.map(toPage) };
	}

	private async save(key: string, json: string | null, call: number) {
		const { viewId } = this;
		const change = crypto.randomUUID();
		const saved = await this.client.saveChoice({ viewId, change, key, json });
		if (!saved.ok) {
			this.store.setState({ error: saved.code });
			return saved;
		}
		// An older save that lands says nothing of a newer one.
		if (this.unsaved.get(key) === call) this.unsaved.delete(key);
		if (json === null) this.known.delete(key);
		else this.known.set(key, json);
		if (this.store.getState().error !== "send") {
			this.store.setState({ error: null });
		}
		void this.refresh();
		return saved;
	}

	private async read(): Promise<FleetPageStorageAnswer<FleetPageChoices>> {
		const { delivered } = this;
		const read = await this.client.choices(this.viewId);
		if (!read.ok || delivered !== this.delivered) return read;
		const { changes, waiting, unsent, values } = read.value;
		// Only this read is in the queue, so no save came after it was asked for.
		if (this.queued === 1) this.isBehind = false;
		const isNew = !isSameList(changes, this.store.getState().changes);
		this.store.setState(({ error }) => ({
			changes,
			isWaiting: waiting,
			unsent,
			error: error === "send" && changes.length === 0 ? null : error,
		}));
		if (isNew) this.settle();
		this.endOutcome();
		// The page's own later writes would look undone by an older value.
		const isLast = this.queued === 1;
		if (this.post && isLast && this.isNews(values)) {
			this.learn(values);
			this.post({ type: "changed", values: values.map(toPage) });
		}
		return read;
	}

	private isNews(values: FleetPageValue[]): boolean {
		return (
			values.length !== this.known.size ||
			values.some(({ key, json }) => this.known.get(key) !== json)
		);
	}

	private learn(values: FleetPageValue[]): void {
		this.known = new Map(values.map(({ key, json }) => [key, json]));
	}
}
