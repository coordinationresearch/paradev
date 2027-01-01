import { useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/react";
import { useMemo } from "react";
import type { IconType } from "react-icons";
import { BsTerminalPlus } from "react-icons/bs";
import {
	LuGitCompareArrows,
	LuHistory,
	LuMessageSquare,
	LuSearch,
} from "react-icons/lu";
import { TbWorld } from "react-icons/tb";
import { GitHubStarPill } from "renderer/components/GitHubStarPill";
import { useNow } from "renderer/hooks/useNow";
import { useHotkeyDisplay } from "renderer/hotkeys";
import supersetEmptyStateWordmark from "renderer/screens/main/components/WorkspaceView/ContentView/TabsContent/assets/superset-empty-state-wordmark.svg";
import { EmptyTabActionButton } from "renderer/screens/main/components/WorkspaceView/ContentView/TabsContent/components/EmptyTabActionButton";
import { useTheme } from "renderer/stores/theme";

interface RestorableAgent {
	terminalId: string;
	agentLabel: string;
	endedAt: number;
}

interface WorkspaceEmptyStateProps<Session extends RestorableAgent> {
	onOpenBrowser: () => void;
	onOpenChanges: () => void;
	onOpenChat?: (() => void) | undefined;
	onOpenQuickOpen: () => void;
	onOpenTerminal: () => void;
	/** Fleet: the agents that died here, for the rows that bring one back. */
	restore?: {
		sessions: readonly Session[];
		onRestore: (session: Session) => void;
	};
}

interface WorkspaceEmptyStateAction {
	display: string[];
	icon: IconType;
	id: string;
	label: string;
	onClick: () => void;
}

export function WorkspaceEmptyState<Session extends RestorableAgent>({
	onOpenBrowser,
	onOpenChanges,
	onOpenChat,
	onOpenQuickOpen,
	onOpenTerminal,
	restore,
}: WorkspaceEmptyStateProps<Session>) {
	const { t } = useLingui();
	const { formatRelativeTime } = useFormat();
	const now = useNow(60_000);
	const activeTheme = useTheme();
	const { keys: newGroupDisplay } = useHotkeyDisplay("NEW_GROUP");
	const { keys: newChatDisplay } = useHotkeyDisplay("NEW_CHAT");
	const { keys: newBrowserDisplay } = useHotkeyDisplay("NEW_BROWSER");
	const { keys: quickOpenDisplay } = useHotkeyDisplay("QUICK_OPEN");
	const { keys: openChangesDisplay } = useHotkeyDisplay("OPEN_DIFF_VIEWER");

	const actions = useMemo<Array<WorkspaceEmptyStateAction>>(
		() => [
			{
				id: "terminal",
				label: t({
					message: "Open Terminal",
				}),
				display: newGroupDisplay,
				icon: BsTerminalPlus,
				onClick: onOpenTerminal,
			},
			...(onOpenChat
				? [
						{
							id: "chat",
							label: t({ message: "Open Chat" }),
							display: newChatDisplay,
							icon: LuMessageSquare,
							onClick: onOpenChat,
						},
					]
				: []),
			{
				id: "browser",
				label: t({
					message: "Open Browser",
				}),
				display: newBrowserDisplay,
				icon: TbWorld,
				onClick: onOpenBrowser,
			},
			{
				id: "changes",
				label: t({
					message: "Open Changes",
				}),
				display: openChangesDisplay,
				icon: LuGitCompareArrows,
				onClick: onOpenChanges,
			},
			{
				id: "search-files",
				label: t({
					message: "Search Files",
				}),
				display: quickOpenDisplay,
				icon: LuSearch,
				onClick: onOpenQuickOpen,
			},
		],
		[
			newBrowserDisplay,
			newChatDisplay,
			newGroupDisplay,
			onOpenBrowser,
			onOpenChanges,
			onOpenChat,
			onOpenQuickOpen,
			onOpenTerminal,
			openChangesDisplay,
			quickOpenDisplay,
			t,
		],
	);

	return (
		<div className="flex h-full flex-1 items-center justify-center px-6 py-10">
			<div className="w-full max-w-xl">
				<div className="mb-7 flex items-center justify-center py-3">
					<img
						alt="Paradev"
						className={`h-8 w-auto select-none ${
							activeTheme?.type === "dark"
								? "opacity-85"
								: "brightness-0 opacity-75"
						}`}
						draggable={false}
						src={supersetEmptyStateWordmark}
					/>
				</div>
				<div className="mx-auto grid w-full max-w-md gap-0.5">
					{restore?.sessions.map((session) => {
						const { agentLabel, endedAt, terminalId } = session;
						return (
							<EmptyTabActionButton
								key={terminalId}
								className="text-foreground"
								display={[]}
								icon={LuHistory}
								label={t({ message: `Resume ${agentLabel}` })}
								note={formatRelativeTime(endedAt, now)}
								onClick={() => restore.onRestore(session)}
							/>
						);
					})}
					{actions.map((action) => (
						<EmptyTabActionButton
							key={action.id}
							display={action.display}
							icon={action.icon}
							label={action.label}
							onClick={action.onClick}
						/>
					))}
				</div>
				<GitHubStarPill className="mt-6" />
			</div>
		</div>
	);
}
