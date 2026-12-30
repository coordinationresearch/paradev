import { TabVisibilityContext } from "@superset/panes";
import { type ReactNode, useEffect, useState } from "react";
import { useTerminalAgentBindings } from "renderer/hooks/host-service/useTerminalAgentBindings";
import { useWorkspaceTerminalSessions } from "renderer/hooks/host-service/useWorkspaceTerminalSessions";
import { gridPicks, pickTerminal } from "../../../../utils/pickTerminal";
import {
	CHAT_VIEW,
	type PageView,
	type TileView,
} from "../../../../utils/tileViews";
import { TileBeside } from "../TileBeside";
import { TileNote } from "../TileNote";
import { TilePage } from "../TilePage";
import { TileSite } from "../TileSite";
import { TileTerminal } from "../TileTerminal";

/**
 * The session's terminal, with a page or website beside it when one is turned
 * on. The last page stays loaded while it's off, so a flip is instant.
 */
export function TileBody({
	workspaceId,
	view,
	isShown,
	isReachable,
	onShow,
	onEngage,
	onTerminal,
	children,
}: {
	workspaceId: string;
	isReachable: boolean;
	view: TileView;
	isShown: boolean;
	onShow: (key: string) => void;
	onEngage: () => void;
	onTerminal: (terminalId: string | null) => void;
	/** The answer, over the terminal. */
	children: ReactNode;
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

	return (
		<div className="relative flex min-h-0 min-w-0 flex-1">
			<div className="flex min-h-0 min-w-0 flex-1 flex-col">
				<div className="min-h-0 flex-1">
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
				</div>
				{children}
			</div>
			{beside && (
				<TileBeside isShown={!isChat}>
					{beside.kind === "page" ? (
						<TabVisibilityContext value={isShown && !isChat}>
							<TilePage
								key={beside.key}
								workspaceId={workspaceId}
								source={beside.source}
								title={beside.title}
								onEngage={onEngage}
							/>
						</TabVisibilityContext>
					) : isShown ? (
						<TileSite
							key={beside.key}
							workspaceId={workspaceId}
							site={beside}
							onShow={onShow}
							onClosed={() => onShow(CHAT_VIEW.key)}
						/>
					) : null}
				</TileBeside>
			)}
		</div>
	);
}
