import { toast } from "@superset/ui/sonner";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useRef } from "react";
import type { UseHostWorkspacesResult } from "renderer/hooks/host-workspaces/useHostWorkspaces";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { useHostWorkspacesSelector } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import type { WaitingMessage } from "shared/types/waiting-messages";
import { liveTerminals } from "../../../../hooks/liveTerminals";
import { followAnsweredByMessage } from "../../../../utils/answeredByMessage";
import { messagesOnScreen } from "../../../../utils/messagesOnScreen";
import { sendWaitingMessage } from "../../../../utils/sendWaitingMessage";
import { useWaitingMessagesStore } from "../../../../utils/waitingMessages";
import type { ReadHost } from "../useHostReadings";
import { heldNotice } from "./heldNotice";

/** The Mac listed its terminals over the connection it has now. */
function answers(hostId: string): boolean {
	const connectedAt = liveTerminals.connectedAt(hostId);
	return (
		connectedAt !== null &&
		liveTerminals.readings(hostId).at(-1)?.connectedAt === connectedAt
	);
}

/** Whether its Mac stopped listing the terminal, or null while it can't say. */
function isTerminalGone({
	hostId,
	terminalId,
}: WaitingMessage): boolean | null {
	const reading = liveTerminals.readings(hostId).at(-1);
	if (!reading || reading.suspect || !answers(hostId)) return null;
	return !reading.ids.has(terminalId);
}

const toastId = (terminalId: string) => `fleet-waiting-message-${terminalId}`;

/** Changes when the user archives a session or takes one back. */
const archivedLines = ({ archivedWorkspaces }: UseHostWorkspacesResult) =>
	archivedWorkspaces
		.map(({ id, archivedAt }) => `${id} ${archivedAt}`)
		.sort()
		.join("\n");

/**
 * Sends each waiting message once its Mac answers, whatever is on screen, and
 * tries again with each reading. One that was held gets a toast when no pane
 * shows it, since nothing else would say it never went. The toast is over once
 * the user closes it or archives the session.
 */
export function useWaitingMessages(
	hosts: readonly ReadHost[],
	readWorkspaces: () => UseHostWorkspacesResult,
): void {
	const navigate = useNavigate();
	const archived = useHostWorkspacesSelector(archivedLines);
	/** What each toast says now, by terminal id. */
	const toldRef = useRef(new Map<string, string>());

	const tellHeld = (message: WaitingMessage, action: "copy" | "open") => {
		const { terminalId, workspaceId, text, rev } = message;
		const { discard, markNoticed } = useWaitingMessagesStore.getState();
		const noticed = () => void markNoticed(terminalId, rev).catch(console.warn);
		toast.warning("A message you left wasn't sent", {
			id: toastId(terminalId),
			description: readWorkspaces().findWorkspace(workspaceId)?.name,
			action:
				action === "copy"
					? {
							label: "Copy",
							onClick: () =>
								void navigator.clipboard
									.writeText(text)
									.then(() => discard(terminalId, rev)),
						}
					: {
							label: "Open",
							onClick: () => {
								noticed();
								void navigateToWorkspace(workspaceId, navigate, {
									search: { terminalId },
								});
							},
						},
			onDismiss: () => {
				// One this hook takes down is out of the map by then.
				if (toldRef.current.has(terminalId)) noticed();
			},
			duration: Number.POSITIVE_INFINITY,
		});
	};
	const tellAll = useEffectEvent(() => {
		const told = toldRef.current;
		const { messages, markNoticed } = useWaitingMessagesStore.getState();
		const noticeOf = (message: WaitingMessage) =>
			heldNotice(message, {
				archivedAt:
					readWorkspaces().findWorkspace(message.workspaceId)?.archivedAt ??
					null,
				isTerminalGone:
					isTerminalGone(message) ??
					told.get(message.terminalId) === `${message.rev} copy`,
			});
		for (const [terminalId, said] of [...told]) {
			const message = messages[terminalId];
			const notice = message ? noticeOf(message) : "none";
			const isShown = notice === "copy" || notice === "open";
			const isOutdated = said !== `${message?.rev} ${notice}`;
			// A pane that shows the message again replaces an outdated toast.
			if (isShown && !(isOutdated && messagesOnScreen.has(terminalId)))
				continue;
			told.delete(terminalId);
			toast.dismiss(toastId(terminalId));
		}
		for (const message of Object.values(messages)) {
			const { terminalId, rev } = message;
			const notice = noticeOf(message);
			if (notice === "none") continue;
			if (notice === "over") {
				void markNoticed(terminalId, rev).catch(console.warn);
				continue;
			}
			const says = `${rev} ${notice}`;
			if (told.get(terminalId) === says) continue;
			if (messagesOnScreen.has(terminalId)) continue;
			told.set(terminalId, says);
			tellHeld(message, notice);
		}
	});

	useEffect(() => useWaitingMessagesStore.getState().follow(), []);
	useEffect(followAnsweredByMessage, []);

	// biome-ignore lint/correctness/useExhaustiveDependencies: told again when the user archives a session
	useEffect(() => tellAll(), [archived]);
	useEffect(() => {
		const stops = [
			useWaitingMessagesStore.subscribe(() => tellAll()),
			liveTerminals.subscribe(() => tellAll()),
		];
		return () => {
			for (const stop of stops) stop();
		};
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
