/** Names the agent that sent a request. For display only: a caller can forge it, so it must never grant access. */
export const FLEET_STARTED_BY_HEADER = "x-fleet-started-by";

const MAX_HEADER_LENGTH = 1024;
const MAX_ID_LENGTH = 128;

export type StartedBy = {
	hostId: string;
	workspaceId: string;
	terminalId: string;
	agentId?: string;
	launchId?: string;
	agentSessionId?: string;
	chatSessionId?: string;
};

const OPTIONAL = [
	"agentId",
	"launchId",
	"agentSessionId",
	"chatSessionId",
] as const;

const isId = (value: unknown): value is string =>
	typeof value === "string" &&
	value.length > 0 &&
	value.length <= MAX_ID_LENGTH;

export function encodeStartedBy(value: StartedBy): string {
	return encodeURIComponent(JSON.stringify(value));
}

export function decodeStartedBy(
	raw: string | undefined,
): StartedBy | undefined {
	if (!raw || raw.length > MAX_HEADER_LENGTH) return undefined;
	let parsed: unknown;
	try {
		parsed = JSON.parse(decodeURIComponent(raw));
	} catch {
		return undefined;
	}
	if (typeof parsed !== "object" || parsed === null) return undefined;
	const fields = parsed as Record<string, unknown>;
	const { hostId, workspaceId, terminalId } = fields;
	if (!isId(hostId) || !isId(workspaceId) || !isId(terminalId)) {
		return undefined;
	}
	const startedBy: StartedBy = { hostId, workspaceId, terminalId };
	for (const key of OPTIONAL) {
		const value = fields[key];
		if (value === undefined) continue;
		if (!isId(value)) return undefined;
		startedBy[key] = value;
	}
	return startedBy;
}
