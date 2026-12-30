import { useTerminalAgentBinding } from "renderer/hooks/host-service/useTerminalAgentBindings";
import { useWorkspaceHostUrl } from "renderer/hooks/host-service/useWorkspaceHostUrl";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { terminalRuntimeRegistry } from "renderer/lib/terminal/terminal-runtime-registry";
import type {
	FleetPick,
	FleetQuestion,
	FleetSendResult,
} from "../../utils/fleetAsks";
import { typeAnswer } from "../../utils/typeAnswer";

export type TypeAnswer = (
	ask: FleetQuestion,
	pick: FleetPick,
) => Promise<FleetSendResult | null>;

/** Types an answer into this terminal's session, or gives null when nothing was typed. */
export function useTypeAnswer({
	workspaceId,
	terminalId,
	terminalInstanceId,
}: {
	workspaceId: string;
	terminalId: string;
	terminalInstanceId: string;
}): TypeAnswer {
	const agent = useTerminalAgentBinding(workspaceId, terminalId);
	const hostUrl = useWorkspaceHostUrl(workspaceId);
	return async (ask, pick) => {
		const release = terminalRuntimeRegistry.holdKeys(
			terminalId,
			terminalInstanceId,
		);
		let isSent = false;
		try {
			const client = hostUrl ? getHostServiceClientByUrl(hostUrl) : null;
			const result = await typeAnswer({ ask, pick, agent, client });
			isSent = result?.isSent === true;
			return result;
		} finally {
			release(isSent);
		}
	};
}
