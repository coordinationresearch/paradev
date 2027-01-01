import { TRPCClientError } from "@trpc/client";
import type { TerminalAgentBinding } from "renderer/hooks/host-service/useTerminalAgentBindings";
import type { HostServiceClient } from "renderer/lib/host-service-client";
import {
	type FleetPick,
	type FleetQuestion,
	type FleetSendResult,
	SKEW_MS,
} from "../fleetAsks";

/** The part of a Mac's client an answer needs. */
interface Client {
	terminal: Pick<HostServiceClient["terminal"], "answerWhileRead">;
}

// Fleet's score of the user's answers finds these in the session, as the sorter writes
// them.
const TAKEN =
	" (Your recommendation, sent via ParaFleet Driver, pressed by the user.)";
const PICKED =
	" (Suggested answer, sent via ParaFleet Driver, pressed by the user.)";

/** A command there, or words that the sorter hid a secret in: it knows what to type instead. */
const NOT_WORDS = /^\s*[/!#]|\n|\[redacted\]/;

const GIVE_UP_MS = 15_000;

/** The refusals after which something may have been typed. */
const DOUBTS: Partial<Record<string, string>> = {
	"in-doubt":
		"Your answer may be in the box, not sent. Look before you press Return",
	answered: "This question already got an answer. Look at the terminal first",
};

/**
 * What to type, or null when the launcher has to send it. The strip keeps the
 * answers it drew first, so one it shows may belong to an earlier question.
 */
function wordsOf(
	{ recommendation, suggestions }: FleetQuestion,
	{ n, set, text, edited }: FleetPick,
): string | null {
	if (set === null) {
		if (text !== recommendation || NOT_WORDS.test(text)) return null;
		return text.trim() + TAKEN;
	}
	// Only the launcher can tell Fleet which suggested answer the user's own words came from.
	if (edited) return null;
	const listed = suggestions?.items.find((item) => item.n === n);
	if (suggestions?.set !== set || listed?.text !== text) return null;
	if (!listed.sends) return null;
	// "/" and "!" are commands there.
	return /^\s*[/!]/.test(text) ? null : text + PICKED;
}

/**
 * The turn that asked, when the agent still waits on it: the turn ended before
 * Fleet read the question, and nothing has happened in the session since.
 */
function askingTurn(
	{ readAt }: FleetQuestion,
	agent: TerminalAgentBinding | undefined,
): { sessionId: string; read: number } | null {
	if (readAt === undefined || !agent?.agentSessionId) return null;
	if (agent.agentId !== "claude" || agent.endedAt !== undefined) return null;
	if (agent.lastEventType !== "Stop") return null;
	if (agent.lastEventAt >= readAt * 1000 - SKEW_MS) return null;
	return { sessionId: agent.agentSessionId, read: agent.lastEventAt };
}

/**
 * A request on a dead link never settles by itself, and one that shares its
 * trip with others doesn't end when its own signal does.
 */
async function within<T>(ms: number, request: Promise<T>): Promise<T> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const late = new Promise<never>((_, reject) => {
		timer = setTimeout(() => reject(new Error("no word in time")), ms);
	});
	try {
		return await Promise.race([request, late]);
	} finally {
		clearTimeout(timer);
	}
}

/** The Mac's version is older than the call, so it typed nothing. */
const lacksTheCall = (error: unknown) =>
	error instanceof TRPCClientError && error.data?.code === "NOT_FOUND";

/**
 * Has the session's own Mac type the user's answer, in one trip. That Mac checks that
 * the box is empty, and that the agent waits on the same turn, before the text and before the Return.
 * Null means that nothing was typed, so the launcher may send it. Anything less
 * sure is uncertain, and nothing sends that answer again.
 */
export async function typeAnswer({
	ask,
	pick,
	agent,
	client,
}: {
	ask: FleetQuestion;
	pick: FleetPick;
	agent: TerminalAgentBinding | undefined;
	client: Client | null;
}): Promise<FleetSendResult | null> {
	const text = wordsOf(ask, pick);
	const turn = askingTurn(ask, agent);
	if (!client || text === null || !turn) return null;
	const { workspace: workspaceId, terminal: terminalId } = ask;
	try {
		const result = await within(
			GIVE_UP_MS,
			client.terminal.answerWhileRead.mutate({
				workspaceId,
				terminalId,
				text,
				...turn,
			}),
		);
		if (result.sent) {
			return { isSent: true, typed: { text, after: turn.read } };
		}
		const why = DOUBTS[result.why];
		return why ? { isSent: false, why, uncertain: true } : null;
	} catch (error) {
		if (lacksTheCall(error)) return null;
		return { isSent: false, why: null, uncertain: true };
	}
}
