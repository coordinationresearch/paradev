import { claudeModeOn, modelOn } from "@superset/shared/fleet-agent-terminal";
import { useQuery } from "@tanstack/react-query";
import type { UsageQuotaWindow } from "renderer/hooks/host-service/useHostUsageQuota";
import {
	getHostServiceClientByUrl,
	isHostServiceConnectionError,
} from "renderer/lib/host-service-client";
import { isModel } from "../../utils/agentSettings";

const READ_MS = 2_000;
/** A long turn still names the model from before. After this the file is right: the user changed it elsewhere. */
const PICK_MS = 30 * 60_000;

export interface ShownSettings {
	model: string | null;
	effort: string | null;
	permission: string | null;
	contextUsed: number | null;
	contextSize: number | null;
	/** The plan's, for an account ParaDev has no login for. */
	limits: readonly UsageQuotaWindow[] | null;
	/** The Mac couldn't read the agent's file, as when it runs an older ParaDev. */
	isUnread: boolean;
}

/** What the user picked here, by terminal, until the agent's file has it. */
export const modelPicks = new Map<
	string,
	{
		/** The id of the choice, "opus" for "claude-opus-5-6". */
		model: string;
		effort: string;
		at: number;
	}
>();
export const permissionPicks = new Map<
	string,
	{ permission: string; at: number }
>();

/** The user's pick, unless the file has caught up with it. */
function standing<T extends { at: number }>(
	picks: Map<string, T>,
	terminalId: string,
	isInFile: (pick: T) => boolean,
): T | undefined {
	const pick = picks.get(terminalId);
	if (!pick) return undefined;
	if (Date.now() - pick.at <= PICK_MS && !isInFile(pick)) return pick;
	picks.delete(terminalId);
	return undefined;
}

/** Reads them once, and every two seconds while `isLive`. */
export function useShownSettings({
	hostUrl,
	workspaceId,
	terminalId,
	agentId,
	isLive,
	isPaused = false,
}: {
	hostUrl: string | null;
	workspaceId: string;
	terminalId: string;
	agentId: "claude" | "codex";
	isLive: boolean;
	isPaused?: boolean;
}) {
	const target = { workspaceId, terminalId };
	return useQuery({
		queryKey: ["fleet-agent-settings", hostUrl, workspaceId, terminalId],
		enabled: hostUrl !== null && !isPaused,
		refetchInterval: isLive && READ_MS,
		refetchOnWindowFocus: isLive,
		refetchOnReconnect: isLive,
		gcTime: 60_000,
		queryFn: async (): Promise<ShownSettings> => {
			const client = getHostServiceClientByUrl(hostUrl ?? "");
			const [file, screen] = await Promise.all([
				// The screen still says some of it.
				client.terminalAgents.sessionSettings.query(target).catch((error) => {
					if (isHostServiceConnectionError(error)) throw error;
					return undefined;
				}),
				client.terminal.snapshot
					.query(target)
					.then(({ text }) => text)
					.catch(() => ""),
			]);
			const mode = agentId === "claude" ? claudeModeOn(screen) : null;
			const picked = standing(
				modelPicks,
				terminalId,
				({ model, effort }) =>
					file?.model != null &&
					isModel({ id: model }, file.model) &&
					file.effort === effort,
			);
			// Claude's screen says its mode at once.
			const allowed = mode
				? undefined
				: standing(
						permissionPicks,
						terminalId,
						({ permission }) => file?.permission === permission,
					);
			const running = file?.model
				? { model: file.model, effort: file.effort }
				: modelOn(screen);
			return {
				model: picked?.model ?? running?.model ?? null,
				effort: picked?.effort ?? running?.effort ?? null,
				contextUsed: file?.contextUsed ?? null,
				contextSize: file?.contextSize ?? null,
				limits: file?.limits ?? null,
				isUnread: file === undefined,
				permission: mode ?? allowed?.permission ?? file?.permission ?? null,
			};
		},
	});
}
