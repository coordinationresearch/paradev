import {
	emptySnapshot,
	type OutboxEntry,
	type SessionSnapshot,
} from "@superset/chat/core";
import { type ReactNode, type Ref, useEffect, useRef } from "react";
import type { OpenFile } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import type { TranscriptHandle } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript";
import type { HeldBack } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/providers/HeldBackProvider";
import type { ChatRead } from "../../../../hooks/useTerminalChat";
import { FleetChatTranscript } from "../FleetChatTranscript";
import { FleetChatBlank } from "./components/FleetChatBlank";
import { useChatKey } from "./hooks/useChatKey";
import { SessionPicturesProvider } from "./providers/SessionPicturesProvider";

const NEW_CHAT = emptySnapshot();

/** The messages, or what stands in their place until there are some. */
export function FleetChatBody({
	terminalId,
	file,
	snapshot,
	outbox,
	heldBack = null,
	end,
	read,
	isWorking,
	hasOlder,
	onLoadOlder,
	isActive,
	onCloseFind,
	onShowTerminal,
	workspaceId,
	worktreePath,
	onOpenFile,
	onAtEnd,
	onLeaveMessages,
	transcriptRef,
}: {
	terminalId: string;
	/** The session's file, once the agent has one. */
	file: string | undefined;
	snapshot: SessionSnapshot | null;
	outbox: OutboxEntry[];
	/** The one in `outbox` that waits for its agent's Mac. */
	heldBack?: HeldBack | null;
	/** What comes after the last message. */
	end?: ReactNode;
	read: ChatRead;
	isWorking: boolean;
	hasOlder: boolean;
	onLoadOlder: () => Promise<boolean>;
	isActive: boolean;
	onCloseFind: () => void;
	onShowTerminal: () => void;
	workspaceId: string;
	worktreePath: string | undefined;
	onOpenFile: OpenFile;
	onAtEnd?: (isAtEnd: boolean) => void;
	onLeaveMessages?: (words?: string) => void;
	transcriptRef?: Ref<TranscriptHandle>;
}) {
	const chatKey = useChatKey(file);
	/** What the user sent is the whole chat until the agent's file is there. */
	const isNew = !snapshot && read !== "too-old" && outbox.length > 0;
	const drawn = snapshot ?? (isNew ? NEW_CHAT : null);
	const blank = read === "empty" && isWorking ? "loading" : read;
	const isLoading = !drawn && blank === "loading";
	const wasLoading = useRef(false);
	useEffect(() => {
		wasLoading.current = isLoading;
	}, [isLoading]);
	return (
		<>
			{drawn && (
				<SessionPicturesProvider
					// Another chat is read from its own end.
					key={chatKey}
					workspaceId={workspaceId}
					terminalId={terminalId}
					file={file}
				>
					<FleetChatTranscript
						chatId={`${terminalId}:${file ?? "new"}`}
						snapshot={drawn}
						outbox={outbox}
						heldBack={heldBack}
						end={end}
						hasOlder={hasOlder}
						onLoadOlder={onLoadOlder}
						isActive={isActive}
						isWaitedFor={wasLoading.current && !isNew}
						onCloseFind={onCloseFind}
						workspaceId={workspaceId}
						worktreePath={worktreePath}
						onOpenFile={onOpenFile}
						onAtEnd={onAtEnd}
						onLeaveMessages={onLeaveMessages}
						ref={transcriptRef}
					/>
				</SessionPicturesProvider>
			)}
			<FleetChatBlank
				read={drawn ? "ready" : blank}
				onShowTerminal={onShowTerminal}
			/>
		</>
	);
}
