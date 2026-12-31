import { TRPCClientError } from "@trpc/client";
import {
	useCallback,
	useEffect,
	useMemo,
	useState,
	useSyncExternalStore,
} from "react";
import { useWorkspaceHostUrl } from "renderer/hooks/host-service/useWorkspaceHostUrl";
import { keptChats } from "../../utils/keptChats";
import { paneReads } from "../../utils/paneReads";
import { settled } from "../../utils/terminalChat";

const WORKING_MS = 1_000;
const WAITING_MS = 3_000;

export type ChatRead =
	| "loading"
	| "ready"
	/** The agent hasn't written anything yet. */
	| "empty"
	/** Its Mac runs a ParaDev from before this view. */
	| "too-old"
	| "failed";

/** The chat in this terminal's session file, read again while it's on screen. */
export function useTerminalChat({
	workspaceId,
	terminalId,
	agent,
}: {
	workspaceId: string;
	terminalId: string;
	agent: { isWorking: boolean; isStopped: boolean; lastEventAt: number };
}) {
	const { isWorking, isStopped, lastEventAt } = agent;
	const hostUrl = useWorkspaceHostUrl(workspaceId);
	const watch = useCallback(
		(watcher: () => void) => keptChats.watch(terminalId, watcher),
		[terminalId],
	);
	const chat = useSyncExternalStore(watch, () => keptChats.get(terminalId));
	const [trouble, setTrouble] = useState<"too-old" | "failed" | null>(null);
	const readPage = useMemo(
		() => (hostUrl ? paneReads({ hostUrl, workspaceId, terminalId }) : null),
		[hostUrl, workspaceId, terminalId],
	);

	// biome-ignore lint/correctness/useExhaustiveDependencies: an event from the agent reads its file at once
	useEffect(() => {
		if (!readPage) return;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let isOver = false;
		const poll = async () => {
			if (!document.hidden) {
				const found = await readPage("newer").then(
					() => null,
					(error: unknown) =>
						error instanceof TRPCClientError && error.data?.code === "NOT_FOUND"
							? "too-old"
							: "failed",
				);
				if (!isOver) setTrouble(found);
			}
			if (isOver) return;
			timer = setTimeout(poll, isWorking ? WORKING_MS : WAITING_MS);
		};
		void poll();
		return () => {
			isOver = true;
			clearTimeout(timer);
		};
	}, [readPage, isWorking, lastEventAt]);

	const snapshot = useMemo(
		() =>
			chat
				? settled(chat.snapshot, {
						status: isWorking ? "working" : "waiting",
						at: lastEventAt,
						isStopped,
					})
				: null,
		[chat, isWorking, isStopped, lastEventAt],
	);
	const loadOlder = useCallback(
		async () => (readPage ? readPage("older") : false),
		[readPage],
	);
	/** What the file has now. Null when it can't be read. */
	const readNow = useCallback(async () => {
		const isRead = await readPage?.("newer").catch(() => false);
		return isRead ? (keptChats.get(terminalId)?.snapshot ?? null) : null;
	}, [readPage, terminalId]);
	const read: ChatRead = chat
		? "ready"
		: (trouble ?? (chat === null ? "empty" : "loading"));
	return { chat: chat ?? null, snapshot, read, loadOlder, readNow };
}
