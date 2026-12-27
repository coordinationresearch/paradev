import { TabVisibilityContext } from "@superset/panes";
import { agentStatusFromEvent } from "@superset/shared/agent-status";
import { useEffect, useState } from "react";
import { useTerminalAgentBindings } from "renderer/hooks/host-service/useTerminalAgentBindings";
import { useWorkspaceTerminalSessions } from "renderer/hooks/host-service/useWorkspaceTerminalSessions";
import { gridPicks, pickTerminal } from "../../../../utils/pickTerminal";
import {
	CHAT_VIEW,
	type PageView,
	type TileView,
} from "../../../../utils/tileViews";
import { TileLayer } from "../TileLayer";
import { TileNote } from "../TileNote";
import { TilePage } from "../TilePage";
import { TileReply } from "../TileReply";
import { TileSite } from "../TileSite";
import { TileTerminal } from "../TileTerminal";

/**
 * What the tile shows: the session's terminal, or a page or website with a reply
 * box. The terminal and the last page stay loaded behind, so a flip is instant.
 */
export function TileBody({
	workspaceId,
	view,
	isReachable,
	onShow,
	onEngage,
	onTerminal,
}: {
	workspaceId: string;
	isReachable: boolean;
	view: TileView;
	onShow: (key: string) => void;
	onEngage: () => void;
	onTerminal: (terminalId: string | null) => void;
}) {
	const bindings = useTerminalAgentBindings(workspaceId);
	const { data, isError } = useWorkspaceTerminalSessions(workspaceId);
	const [terminalId, setTerminalId] = useState<string | null>(
		() => gridPicks.get(workspaceId) ?? null,
	);
	const picked = data
		? pickTerminal({
				current: terminalId,
				sessions: data.sessions,
				bindings: bindings.values(),
			})
		: terminalId;
	useEffect(() => {
		setTerminalId(picked);
		gridPicks.set(workspaceId, picked);
		onTerminal(picked);
	}, [onTerminal, workspaceId, picked]);

	const [keptPage, setKeptPage] = useState<PageView | null>(null);
	const nextKept =
		view.kind === "page" ? view : view.kind === "site" ? null : keptPage;
	if (nextKept !== keptPage) setKeptPage(nextKept);
	const isChat = view.kind === "chat";
	// A website is a native view, which would cover the chat if it stayed.
	const beside = isChat ? nextKept : view;

	const agent = picked === null ? undefined : bindings.get(picked);
	const canTell = data !== undefined;
	const block =
		canTell && (!agent || agent.endedAt != null)
			? "no-agent"
			: agent && agentStatusFromEvent(agent.lastEventType) === "permission"
				? "asking"
				: null;
	const showChat = () => onShow(CHAT_VIEW.key);
	return (
		<div className="relative min-h-0 min-w-0 flex-1">
			<TileLayer isShown={isChat}>
				{picked ? (
					<TileTerminal
						key={picked}
						workspaceId={workspaceId}
						terminalId={picked}
						hasPill={isReachable}
					/>
				) : (
					<TileNote>
						{data
							? "No live terminal"
							: isError
								? "Couldn't read its terminals"
								: "Connecting…"}
					</TileNote>
				)}
			</TileLayer>
			{beside && (
				<TileLayer isShown={!isChat}>
					<div className="flex min-h-0 min-w-0 flex-1">
						{beside.kind === "page" ? (
							<TabVisibilityContext value={!isChat}>
								<TilePage
									key={beside.key}
									workspaceId={workspaceId}
									source={beside.source}
									title={beside.title}
									onEngage={onEngage}
								/>
							</TabVisibilityContext>
						) : (
							<TileSite
								key={beside.key}
								workspaceId={workspaceId}
								site={beside}
								onShow={onShow}
								onClosed={showChat}
							/>
						)}
					</div>
					<TileReply
						workspaceId={workspaceId}
						terminalId={agent ? picked : null}
						about={beside.title}
						block={block}
						onShowChat={showChat}
					/>
				</TileLayer>
			)}
		</div>
	);
}
