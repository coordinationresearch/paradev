import type { OutboxEntry, SessionSnapshot } from "@superset/chat/core";
import { useTimeline } from "@superset/chat/react";
import { MessageScroller } from "@superset/chat-ui/MessageScroller";
import { type ReactNode, type Ref, useMemo, useRef } from "react";
import type { OpenFile } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import {
	Transcript,
	type TranscriptHandle,
} from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript";
import { useChildrenByParent } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/hooks/useChildrenByParent";
import {
	type HeldBack,
	HeldBackProvider,
} from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/providers/HeldBackProvider";
import { NestedItemsProvider } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/providers/NestedItemsProvider";
import { ReplyEndingProvider } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/providers/ReplyEndingProvider";
import { TranscriptPluginsProvider } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/providers/TranscriptPluginsProvider";
import { TurnFilesProvider } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/providers/TurnFilesProvider";
import { ChatPaneActionsProvider } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/providers/ChatPaneActionsProvider";
import { useSessionLinks } from "../../../../hooks/useSessionLinks";
import { finalReplies } from "../../../../utils/finalReplies";
import { linkCards, withLinkCards } from "../../../../utils/sessionLinks";
import { FLEET_GLASS_CLASSNAME } from "../../../FleetChatBox";
import { useSettle } from "../../hooks/useSettle";
import { useThreadSlide } from "../../hooks/useThreadSlide";
import { ChatEnd } from "./components/ChatEnd";
import { useOpenTurnFiles } from "./hooks/useOpenTurnFiles";
import { useReplyEnding } from "./hooks/useReplyEnding";
import { useStayAtOpenedRow } from "./hooks/useStayAtOpenedRow";
import { LinkCardsProvider } from "./providers/LinkCardsProvider";
import { SessionPagesProvider } from "./providers/SessionPagesProvider";

const ignore = () => {};

const TO_END_CLASSNAME = `${FLEET_GLASS_CLASSNAME} text-foreground shadow-none ring-0`;

/** ParaDev's own chat rows, over what the terminal's agent wrote to its file. */
export function FleetChatTranscript({
	chatId,
	snapshot,
	outbox,
	heldBack = null,
	end,
	hasOlder,
	onLoadOlder,
	isActive,
	isWaitedFor = false,
	onCloseFind,
	workspaceId,
	worktreePath,
	onOpenFile,
	onAtEnd,
	onLeaveMessages,
	ref,
}: {
	chatId: string;
	snapshot: SessionSnapshot;
	outbox: OutboxEntry[];
	/** The one in `outbox` that waits for its agent's Mac. */
	heldBack?: HeldBack | null;
	/** What comes after the last message. */
	end?: ReactNode;
	hasOlder: boolean;
	onLoadOlder: () => Promise<boolean>;
	isActive: boolean;
	/** The pane was blank while it was read, so its rows come in one by one. */
	isWaitedFor?: boolean;
	onCloseFind: () => void;
	workspaceId: string;
	worktreePath: string | undefined;
	onOpenFile: OpenFile;
	/** Whether the last message is in sight. */
	onAtEnd?: (isAtEnd: boolean) => void;
	/** Puts the keyboard back in the message box, with a message's words when the user takes them along. */
	onLeaveMessages?: (words?: string) => void;
	ref?: Ref<TranscriptHandle>;
}) {
	const timeline = useTimeline(snapshot, { nestChildItems: true });
	const replies = useMemo(() => finalReplies(timeline), [timeline]);
	const endings = useReplyEnding(replies, snapshot);
	const turnFiles = useOpenTurnFiles(replies, endings);
	const links = useSessionLinks(workspaceId, isActive);
	const cards = useMemo(
		() => linkCards(links, workspaceId),
		[links, workspaceId],
	);
	const groups = useMemo(
		() => withLinkCards(replies, cards, hasOlder),
		[replies, cards, hasOlder],
	);
	const childrenByParent = useChildrenByParent(snapshot);
	const nestedItems = useMemo(
		() => ({
			snapshot,
			childrenByParent,
			requestItemBodies: ignore,
			respondToApproval: ignore,
			openSubagent: ignore,
		}),
		[snapshot, childrenByParent],
	);
	const chatRef = useRef<HTMLDivElement | null>(null);
	useSettle(chatRef, isWaitedFor);
	useThreadSlide(chatRef);
	const { followsEnd, onClickCapture } = useStayAtOpenedRow(chatRef);
	return (
		<ChatPaneActionsProvider
			openFile={onOpenFile}
			workspaceId={workspaceId}
			worktreePath={worktreePath}
		>
			<MessageScroller.Provider
				autoScroll={followsEnd}
				defaultScrollPosition="end"
				scrollEdgeThreshold={24}
				scrollPreviousItemPeek={0}
			>
				{onAtEnd && <ChatEnd onAtEnd={onAtEnd} />}
				{/* The chat runs on behind the whole message box and ends at its lower edge. Only its text is clipped: the glass of a button inside the clip blurs nothing. */}
				<div
					ref={chatRef}
					onClickCapture={onClickCapture}
					className="@container relative flex min-h-0 flex-1 [&_[data-chat-viewport]]:[clip-path:inset(0_0_var(--strip-glide))]"
				>
					<NestedItemsProvider value={nestedItems}>
						<TranscriptPluginsProvider access="pending" value={[]}>
							<SessionPagesProvider
								workspaceId={workspaceId}
								isActive={isActive}
							>
								<ReplyEndingProvider value={endings}>
									<LinkCardsProvider cards={cards}>
										<TurnFilesProvider value={turnFiles}>
											<HeldBackProvider value={heldBack}>
												<Transcript
													approvals={[]}
													end={end}
													groups={groups}
													hasOlder={hasOlder}
													isActive={isActive}
													onCloseFind={onCloseFind}
													onLoadOlder={onLoadOlder}
													onRequestItemBodies={ignore}
													onRespond={ignore}
													onLeaveMessages={onLeaveMessages}
													outbox={outbox}
													ref={ref}
													sessionId={chatId}
													snapshot={snapshot}
													toEndClassName={TO_END_CLASSNAME}
												/>
											</HeldBackProvider>
										</TurnFilesProvider>
									</LinkCardsProvider>
								</ReplyEndingProvider>
							</SessionPagesProvider>
						</TranscriptPluginsProvider>
					</NestedItemsProvider>
				</div>
			</MessageScroller.Provider>
		</ChatPaneActionsProvider>
	);
}
