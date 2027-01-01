import type { Unsent } from "@superset/shared/fleet-agent-terminal";
import { TRPCClientError } from "@trpc/client";
import { electronTrpcClient } from "renderer/lib/trpc-client";

function codeOf(error: unknown): string | undefined {
	if (error instanceof TRPCClientError) return error.data?.code ?? "NO_ANSWER";
	return error === undefined ? undefined : "OTHER";
}

/** Puts it in the app's log. The error's message can name the user's files, so only its code goes. */
export function noteUnsent(
	why: Unsent | "away" | "behind" | "files" | "starting" | "queued",
	startedAt: number,
	error?: unknown,
): void {
	const ms = Math.max(0, performance.now() - startedAt);
	electronTrpcClient.window.noteFleetUnsent
		.mutate({ why, ms, code: codeOf(error) })
		.catch(() => {});
}
