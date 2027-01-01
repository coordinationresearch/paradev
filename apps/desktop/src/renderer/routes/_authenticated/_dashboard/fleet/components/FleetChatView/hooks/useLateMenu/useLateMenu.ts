import { opensMenu } from "@superset/shared/fleet-agent-terminal";
import { useEffect, useRef } from "react";
import { useWorkspaceHostUrl } from "renderer/hooks/host-service/useWorkspaceHostUrl";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";

const LOOK_MS = 700;
const LOOKS = 15;

/**
 * Shows the terminal when a command that waited for the agent's turn to end
 * opens its menu, long after the send looked for one.
 */
export function useLateMenu({
	workspaceId,
	terminalId,
	agentId,
	command,
	onShowTerminal,
}: {
	workspaceId: string;
	terminalId: string;
	agentId: "claude" | "codex";
	/** The id of the last command the user sent, while the agent is idle. */
	command: string | undefined;
	onShowTerminal: () => void;
}) {
	const hostUrl = useWorkspaceHostUrl(workspaceId);
	const lookedFor = useRef<string>(undefined);
	useEffect(() => {
		if (!command || command === lookedFor.current || !hostUrl) return;
		const client = getHostServiceClientByUrl(hostUrl);
		let timer: ReturnType<typeof setTimeout>;
		let isOver = false;
		const lookIn = (left: number) => {
			timer = setTimeout(async () => {
				const isMenu = await opensMenu({
					client,
					workspaceId,
					terminalId,
					agentId,
				});
				if (isOver) return;
				if (!isMenu && left > 1) return lookIn(left - 1);
				lookedFor.current = command;
				if (isMenu) onShowTerminal();
			}, LOOK_MS);
		};
		lookIn(LOOKS);
		return () => {
			isOver = true;
			clearTimeout(timer);
		};
	}, [workspaceId, terminalId, agentId, hostUrl, command, onShowTerminal]);
}
