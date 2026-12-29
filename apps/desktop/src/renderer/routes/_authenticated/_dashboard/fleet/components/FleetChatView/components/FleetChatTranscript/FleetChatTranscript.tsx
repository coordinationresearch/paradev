import type { OutboxEntry, SessionSnapshot } from "@superset/chat/core";
import { useTimeline } from "@superset/chat/react";
import { MessageScroller } from "@superset/chat-ui/MessageScroller";
import { useMemo } from "react";
import type { OpenFile } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import { Transcript } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript";
import { useChildrenByParent } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/hooks/useChildrenByParent";
import { NestedItemsProvider } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/providers/NestedItemsProvider";
import { TranscriptPluginsProvider } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/providers/TranscriptPluginsProvider";
import { ChatPaneActionsProvider } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/providers/ChatPaneActionsProvider";
import { finalReplies } from "../../../../utils/finalReplies";

const ignore = () => {};

/** ParaDev's own chat rows, over what the terminal's agent wrote to its file. */
export function FleetChatTranscript({
	chatId,
	snapshot,
	outbox,
	hasOlder,
	onLoadOlder,
	isActive,
	onCloseFind,
	workspaceId,
	worktreePath,
	onOpenFile,
}: {
	chatId: string;
	snapshot: SessionSnapshot;
	outbox: OutboxEntry[];
	hasOlder: boolean;
	onLoadOlder: () => Promise<boolean>;
	isActive: boolean;
	onCloseFind: () => void;
	workspaceId: string;
	worktreePath: string | undefined;
	onOpenFile: OpenFile;
}) {
	const timeline = useTimeline(snapshot, { nestChildItems: true });
	const groups = useMemo(() => finalReplies(timeline), [timeline]);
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
	return (
		<ChatPaneActionsProvider
			openFile={onOpenFile}
			workspaceId={workspaceId}
			worktreePath={worktreePath}
		>
			<MessageScroller.Provider
				autoScroll
				defaultScrollPosition="end"
				scrollEdgeThreshold={24}
				scrollPreviousItemPeek={0}
			>
				{/* The chat ends behind the glass of the message box, so none of it shows below the box. */}
				<div className="@container relative flex min-h-0 flex-1 [clip-path:inset(0_0_3rem)]">
					<NestedItemsProvider value={nestedItems}>
						<TranscriptPluginsProvider access="pending" value={[]}>
							<Transcript
								approvals={[]}
								groups={groups}
								hasOlder={hasOlder}
								isActive={isActive}
								onCloseFind={onCloseFind}
								onLoadOlder={onLoadOlder}
								onRequestItemBodies={ignore}
								onRespond={ignore}
								outbox={outbox}
								sessionId={chatId}
								snapshot={snapshot}
							/>
						</TranscriptPluginsProvider>
					</NestedItemsProvider>
				</div>
			</MessageScroller.Provider>
		</ChatPaneActionsProvider>
	);
}
