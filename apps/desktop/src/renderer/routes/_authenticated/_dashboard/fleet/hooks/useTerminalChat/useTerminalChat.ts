import { TRPCClientError } from "@trpc/client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useWorkspaceHostUrl } from "renderer/hooks/host-service/useWorkspaceHostUrl";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { createReadQueue } from "../../utils/readQueue";
import { settled, type TerminalChat, withPage } from "../../utils/terminalChat";

const WORKING_MS = 1_000;
const WAITING_MS = 3_000;
/** A lost link can leave a read unanswered, and the next one waits for it. */
const READ_MS = 20_000;
/** The chats read last, so going back to one shows it at once. */
const KEPT = 6;
const kept = new Map<string, TerminalChat>();

function keep(terminalId: string, chat: TerminalChat) {
	kept.delete(terminalId);
	kept.set(terminalId, chat);
	const [oldest] = kept.keys();
	if (kept.size > KEPT && oldest !== undefined) kept.delete(oldest);
}

type Read =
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
	const [chat, setChat] = useState(() => kept.get(terminalId) ?? null);
	const [read, setRead] = useState<Read>(chat ? "ready" : "loading");
	const chatRef = useRef(chat);

	const readPage = useMemo(
		() =>
			createReadQueue(async (kind) => {
				if (!hostUrl) return false;
				const before = chatRef.current;
				if (kind === "older" && !before?.hasOlder) return false;
				const request = !before
					? ({ kind: "latest" } as const)
					: kind === "older"
						? ({
								kind,
								file: before.file,
								before: before.start,
								loose: before.loose,
							} as const)
						: ({
								kind,
								file: before.file,
								start: before.start,
								turn: before.turn,
								end: before.end,
								loose: before.loose,
							} as const);
				const answer = await getHostServiceClientByUrl(
					hostUrl,
				).terminalAgents.sessionChat.query(
					{ workspaceId, terminalId, request },
					{ signal: AbortSignal.timeout(READ_MS) },
				);
				const after = answer ? withPage(before, answer) : null;
				chatRef.current = after;
				if (after) keep(terminalId, after);
				else kept.delete(terminalId);
				setChat(after);
				setRead(after ? "ready" : "empty");
				return true;
			}),
		[hostUrl, workspaceId, terminalId],
	);

	// biome-ignore lint/correctness/useExhaustiveDependencies: an event from the agent reads its file at once
	useEffect(() => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		let isOver = false;
		const poll = async () => {
			if (!document.hidden) {
				await readPage("newer").catch((error: unknown) => {
					if (isOver || chatRef.current) return;
					const isTooOld =
						error instanceof TRPCClientError &&
						error.data?.code === "NOT_FOUND";
					setRead(isTooOld ? "too-old" : "failed");
				});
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
			chat &&
			settled(chat.snapshot, {
				status: isWorking ? "working" : "waiting",
				at: lastEventAt,
				isStopped,
			}),
		[chat, isWorking, isStopped, lastEventAt],
	);
	const loadOlder = useCallback(() => readPage("older"), [readPage]);
	return { chat, snapshot, read, loadOlder };
}
