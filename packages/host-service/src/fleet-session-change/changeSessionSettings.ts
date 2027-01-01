import {
	changeAgent,
	type TerminalClient,
	type Unchanged,
} from "@superset/shared/fleet-agent-terminal";
import { z } from "zod";
import { sendWhileRead } from "../fleet-waiting-message";
import {
	snapshotSession,
	type TerminalSessionError,
	writeInputToSession,
} from "../terminal/terminal";

export const changeSessionSettingsSchema = z.object({
	workspaceId: z.string(),
	terminalId: z.string(),
	agent: z.object({
		agentId: z.enum(["claude", "codex"]),
		agentSessionId: z.string().optional(),
	}),
	typed: z.string(),
	said: z.array(z.string()),
	isLeft: z.boolean(),
	change: z.discriminatedUnion("kind", [
		z.object({
			kind: z.literal("model"),
			name: z.string(),
			effort: z.string(),
		}),
		z.object({
			kind: z.literal("permission"),
			id: z.string(),
			row: z.string().optional(),
		}),
	]),
});

function done<T extends object>(result: T | TerminalSessionError): T {
	if ("error" in result) throw new Error(result.error);
	return result;
}

/** On the agent's own Mac: a change reads the screen many times, and each read from another Mac is slow. */
export function changeSessionSettings(
	input: z.infer<typeof changeSessionSettingsSchema>,
	host: Parameters<typeof sendWhileRead>[1],
): Promise<Unchanged | null> {
	const { db, eventBus } = host;
	const client: TerminalClient = {
		terminal: {
			snapshot: {
				query: async (target) =>
					done(await snapshotSession({ ...target, db, eventBus })),
			},
			writeInput: {
				mutate: async (keys) => done(writeInputToSession(keys)),
			},
			sendWhileRead: { mutate: (message) => sendWhileRead(message, host) },
		},
	};
	return changeAgent({ ...input, client });
}
