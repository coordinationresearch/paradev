import { toast } from "@superset/ui/sonner";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";
import type { UseHostWorkspacesResult } from "renderer/hooks/host-workspaces/useHostWorkspaces";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import type { WaitingMessage } from "shared/types/waiting-messages";
import { liveTerminals } from "../../../../hooks/liveTerminals";
import { followAnsweredByMessage } from "../../../../utils/answeredByMessage";
import { messagesOnScreen } from "../../../../utils/messagesOnScreen";
import { sendWaitingMessage } from "../../../../utils/sendWaitingMessage";
import { useWaitingMessagesStore } from "../../../../utils/waitingMessages";
import type { ReadHost } from "../useHostReadings";

/** The Mac listed its terminals over the connection it has now. */
function answers(hostId: string): boolean {
	const connectedAt = liveTerminals.connectedAt(hostId);
	return (
		connectedAt !== null &&
		liveTerminals.readings(hostId).at(-1)?.connectedAt === connectedAt
	);
}

const toastId = (terminalId: string) => `fleet-waiting-message-${terminalId}`;

/**
 * Sends each waiting message once its Mac answers, whatever is on screen, and
 * tries again with each reading. One that was held gets a toast when no pane
 * shows it, since nothing else would say it never went.
 */
export function useWaitingMessages(
	hosts: readonly ReadHost[],
	readWorkspaces: () => UseHostWorkspacesResult,
): void {
	const navigate = useNavigate();
	const tellHeld = useEffectEvent((message: WaitingMessage) => {
		const { terminalId, workspaceId, text, rev, why } = message;
		toast.warning("A message you left wasn't sent", {
			id: toastId(terminalId),
			description: readWorkspaces().findWorkspace(workspaceId)?.name,
			// A closed agent's terminal may be gone too, and the box with it.
			action:
				why === "closed"
					? {
							label: "Copy message",
							onClick: () =>
								void navigator.clipboard
									.writeText(text)
									.then(() =>
										useWaitingMessagesStore.getState().discard(terminalId, rev),
									),
						}
					: {
							label: "Open",
							onClick: () =>
								void navigateToWorkspace(workspaceId, navigate, {
									search: { terminalId },
								}),
						},
			duration: Number.POSITIVE_INFINITY,
		});
	});

	useEffect(() => useWaitingMessagesStore.getState().follow(), []);
	useEffect(followAnsweredByMessage, []);

	useEffect(() => {
		/** The held message each toast is about. */
		const told = new Map<string, number>();
		const tellAll = () => {
			const { messages } = useWaitingMessagesStore.getState();
			for (const [terminalId, rev] of told) {
				const message = messages[terminalId];
				if (message?.status === "held" && message.rev === rev) continue;
				told.delete(terminalId);
				toast.dismiss(toastId(terminalId));
			}
			for (const message of Object.values(messages)) {
				const { terminalId, status, rev } = message;
				if (status !== "held" || told.has(terminalId)) continue;
				if (messagesOnScreen.has(terminalId)) continue;
				told.set(terminalId, rev);
				tellHeld(message);
			}
		};
		tellAll();
		return useWaitingMessagesStore.subscribe(tellAll);
	}, []);

	useEffect(() => {
		const trying = new Set<string>();
		const urls = new Map(hosts.map(({ hostId, hostUrl }) => [hostId, hostUrl]));
		const tryAll = () => {
			const { messages } = useWaitingMessagesStore.getState();
			for (const message of Object.values(messages)) {
				const { terminalId, hostId, status } = message;
				const url = urls.get(hostId);
				if (status !== "waiting" || trying.has(terminalId)) continue;
				if (!url || !answers(hostId)) continue;
				trying.add(terminalId);
				void sendWaitingMessage(message, getHostServiceClientByUrl(url))
					.catch((error) => {
						console.warn("[waiting-messages] could not try a message", error);
					})
					.finally(() => trying.delete(terminalId));
			}
		};
		tryAll();
		const stops = [
			liveTerminals.subscribe(tryAll),
			useWaitingMessagesStore.subscribe(tryAll),
		];
		return () => {
			for (const stop of stops) stop();
		};
	}, [hosts]);
}
