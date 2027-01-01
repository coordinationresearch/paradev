import type { KeptChats } from "../keptChats";
import type { ChatPlace } from "../readTerminalChat";
import type { TerminalChat } from "../terminalChat";

const AT_ONCE = 3;
/** An agent writes the end of its turn just after it says it stopped. */
const WRITTEN_MS = 1_000;
const RETRY_MS = 60_000;
const NEVER = Number.POSITIVE_INFINITY;

export interface AheadSession extends ChatPlace {
	/** Its chat is read again only when this changes. */
	version: number;
}

interface Wanted {
	session: AheadSession;
	dueAt: number;
	hasFailed: boolean;
}

const isSameSession = (a: AheadSession, b: AheadSession) =>
	a.version === b.version &&
	a.hostUrl === b.hostUrl &&
	a.workspaceId === b.workspaceId;

const afterMs = (ms: number, run: () => void) => {
	const timer = setTimeout(run, ms);
	return () => clearTimeout(timer);
};

/** Reads chats before the user opens them, a few at a time. */
export function createChatsAhead({
	kept,
	read,
	now = () => performance.now(),
	after = afterMs,
}: {
	kept: Pick<KeptChats, "read" | "touch">;
	read: (
		place: ChatPlace,
		before: TerminalChat | null,
	) => Promise<TerminalChat | null>;
	now?: () => number;
	/** Returns what cancels it. */
	after?: (ms: number, run: () => void) => () => void;
}) {
	/** By terminal, the first ones first. */
	let wanted = new Map<string, Wanted>();
	/** The Mac each running read asks, by terminal. */
	const running = new Map<string, string>();
	/** Whether a Mac answered its last read. */
	const answered = new Map<string, boolean>();
	let isOn = false;
	let cancelWake = () => {};

	// A Mac that is down holds a read for 20 s. Until one answers it gets one
	// at a time, and those that failed never take the last place.
	const mayStart = ({ session: { terminalId, hostUrl } }: Wanted) => {
		if (running.has(terminalId)) return false;
		if (answered.get(hostUrl)) return true;
		const unsure = [...running.values()].filter((url) => !answered.get(url));
		if (unsure.includes(hostUrl)) return false;
		return !answered.has(hostUrl) || unsure.length < AT_ONCE - 1;
	};

	const start = async (next: Wanted) => {
		const { terminalId, hostUrl } = next.session;
		next.dueAt = NEVER;
		running.set(terminalId, hostUrl);
		let isKept = false;
		try {
			isKept = await kept.read(terminalId, (before) =>
				read(next.session, before),
			);
			answered.set(hostUrl, true);
			next.hasFailed = false;
		} catch {
			answered.set(hostUrl, false);
			next.hasFailed = true;
		}
		if (!isKept) next.dueAt = now() + RETRY_MS;
		running.delete(terminalId);
		startDue();
	};

	const startDue = () => {
		cancelWake();
		if (!isOn) return;
		const time = now();
		while (running.size < AT_ONCE) {
			const due = [...wanted.values()].filter(
				(one) => one.dueAt <= time && mayStart(one),
			);
			const next = due.find(({ hasFailed }) => !hasFailed) ?? due[0];
			if (!next) break;
			void start(next);
		}
		const later = [...wanted.values()]
			.map(({ dueAt }) => dueAt)
			.filter((dueAt) => dueAt > time);
		const nextAt = Math.min(...later);
		if (nextAt < NEVER) cancelWake = after(nextAt - time, startDue);
	};

	return {
		/** The sessions whose chats to have ready, the first ones first. */
		want(sessions: readonly AheadSession[]) {
			isOn = true;
			const dueAt = now() + WRITTEN_MS;
			const before = wanted;
			wanted = new Map(
				sessions.map((session) => {
					const known = before.get(session.terminalId);
					const isKnown = known && isSameSession(known.session, session);
					return [
						session.terminalId,
						isKnown ? known : { session, dueAt, hasFailed: false },
					];
				}),
			);
			kept.touch(wanted.keys());
			startDue();
		},
		/** Starts no more reads until the next list. */
		stop() {
			isOn = false;
			cancelWake();
		},
	};
}
