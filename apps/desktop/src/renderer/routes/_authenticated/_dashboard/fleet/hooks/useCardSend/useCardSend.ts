import { useWorkspaceHostUrl } from "renderer/hooks/host-service/useWorkspaceHostUrl";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import type { FleetSaid } from "shared/types/fleet-said";
import { sendCardReply } from "../../utils/sendCardReply";

const SETTLE_MS = 2000;

/** Sends an answer to the session whose card is open, if it still waits on what the card shows. */
export function useCardSend(
	workspace: { id: string; hostId: string },
	said: FleetSaid | null,
): (text: string) => Promise<void> {
	const hostUrl = useWorkspaceHostUrl(workspace.id);
	const utils = electronTrpc.useUtils();
	const { hostId } = workspace;
	return async (text) => {
		if (!said) throw new Error("Nothing read from its Mac yet");
		if (!hostUrl) throw new Error("Its Mac doesn't answer");
		await sendCardReply({
			workspaceId: workspace.id,
			text,
			shown: said,
			readSaid: () =>
				utils.window.getFleetSaid.fetch({ hostId }, { staleTime: 0 }),
			client: getHostServiceClientByUrl(hostUrl),
		});
		// The hook writes down the user's answer a moment after the agent takes it.
		setTimeout(
			() => void utils.window.getFleetSaid.invalidate({ hostId }),
			SETTLE_MS,
		);
	};
}
