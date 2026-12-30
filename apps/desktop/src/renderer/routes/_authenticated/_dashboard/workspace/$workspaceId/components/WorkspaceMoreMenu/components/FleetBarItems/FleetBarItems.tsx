import { Trans } from "@lingui/react/macro";
import type { WorkspaceStore } from "@superset/panes";
import {
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuShortcut,
} from "@superset/ui/dropdown-menu";
import { useNavigate } from "@tanstack/react-router";
import {
	Columns2,
	ListTree,
	PanelRight,
	ScrollText,
	SquareTerminal,
	TerminalIcon,
} from "lucide-react";
import { useIsDarkTheme } from "renderer/assets/app-icons/preset-icons";
import { HotkeyMenuShortcut } from "renderer/components/HotkeyMenuShortcut";
import { useAgentConfigs } from "renderer/hooks/useAgentConfigs";
import { resolvePresetIcon } from "renderer/lib/preset-icon";
import { FleetViewItems } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetViewItems";
import { openPaneMenu } from "renderer/routes/_authenticated/_dashboard/fleet/utils/openPaneMenu";
import { useWorkspace } from "renderer/routes/_authenticated/_dashboard/workspace/providers/WorkspaceProvider";
import type { TerminalPresetRow } from "renderer/routes/_authenticated/providers/CollectionsProvider/dashboardSidebarLocal";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import type { StoreApi } from "zustand/vanilla";
import type { PaneViewerData, TerminalPaneData } from "../../../../types";
import { PRESET_HOTKEY_IDS } from "../../../PresetsBar/constants";

export interface FleetActivityControl {
	isOpen: boolean;
	runningCount: number;
	hasNew: boolean;
	onToggle: () => void;
}

interface FleetBarItemsProps {
	store: StoreApi<WorkspaceStore<PaneViewerData>>;
	presets: TerminalPresetRow[];
	onRunPreset: (preset: TerminalPresetRow) => void | Promise<void>;
	onNewTerminal: () => void | Promise<void>;
	onSplitRight: () => void;
	activity: FleetActivityControl;
	isPanelOpen: boolean;
	onTogglePanel: () => void;
	openAfterClose: (action: () => void) => void;
}

/** What had a button of its own in the title bar, with its shortcut. */
export function FleetBarItems({
	store,
	presets,
	onRunPreset,
	onNewTerminal,
	onSplitRight,
	activity,
	isPanelOpen,
	onTogglePanel,
	openAfterClose,
}: FleetBarItemsProps) {
	const { workspace } = useWorkspace();
	const navigate = useNavigate();
	const isDark = useIsDarkTheme();
	const { activeHostUrl } = useLocalHostService();
	const { data: agents } = useAgentConfigs(activeHostUrl);
	const pane = store.getState().getActivePane()?.pane;
	const shownPresets = presets.filter(
		({ pinnedToBar }) => pinnedToBar !== false,
	);

	return (
		<>
			{pane?.kind === "terminal" && (
				<FleetViewItems
					workspaceId={workspace.id}
					terminalId={(pane.data as TerminalPaneData).terminalId}
					paneId={pane.id}
				/>
			)}
			{shownPresets.map((preset, index) => {
				const icon = resolvePresetIcon(preset, agents, isDark);
				const hotkeyId = PRESET_HOTKEY_IDS[index];
				return (
					<DropdownMenuItem
						key={preset.id}
						onSelect={() => openAfterClose(() => void onRunPreset(preset))}
					>
						{icon ? (
							<img src={icon} alt="" className="size-4 object-contain" />
						) : (
							<TerminalIcon className="size-4" />
						)}
						<span className="min-w-0 truncate">{preset.name || "default"}</span>
						{hotkeyId && <HotkeyMenuShortcut hotkeyId={hotkeyId} />}
					</DropdownMenuItem>
				);
			})}
			<DropdownMenuItem
				onSelect={() => openAfterClose(() => void onNewTerminal())}
			>
				<SquareTerminal className="size-4" />
				<Trans>New Terminal</Trans>
				<HotkeyMenuShortcut hotkeyId="NEW_GROUP" />
			</DropdownMenuItem>
			<DropdownMenuItem
				disabled={!pane}
				onSelect={() => openAfterClose(onSplitRight)}
			>
				<Columns2 className="size-4" />
				<Trans>Split Right</Trans>
				<HotkeyMenuShortcut hotkeyId="SPLIT_RIGHT" />
			</DropdownMenuItem>
			<DropdownMenuSeparator />
			<DropdownMenuItem onSelect={() => openAfterClose(activity.onToggle)}>
				<ListTree className="size-4" />
				{activity.isOpen ? (
					<Trans>Hide Activity</Trans>
				) : (
					<Trans>Show Activity</Trans>
				)}
				{(activity.runningCount > 0 || activity.hasNew) && (
					<DropdownMenuShortcut className="flex items-center gap-1.5 tracking-normal">
						{activity.runningCount > 0 && (
							<Trans>{activity.runningCount} running</Trans>
						)}
						{activity.hasNew && (
							<span className="size-1.5 rounded-full bg-blue-500" />
						)}
					</DropdownMenuShortcut>
				)}
			</DropdownMenuItem>
			{pane?.kind === "terminal" && (
				<DropdownMenuItem
					onSelect={() => openAfterClose(() => openPaneMenu(pane.id))}
				>
					<TerminalIcon className="size-4" />
					<Trans>Terminal Sessions</Trans>
				</DropdownMenuItem>
			)}
			<DropdownMenuItem
				onSelect={() => void navigate({ to: "/settings/terminal" })}
			>
				<ScrollText className="size-4" />
				<Trans>Manage Terminal Scripts</Trans>
			</DropdownMenuItem>
			<DropdownMenuItem onSelect={onTogglePanel}>
				<PanelRight className="size-4" />
				{isPanelOpen ? <Trans>Hide Panel</Trans> : <Trans>Show Panel</Trans>}
				<HotkeyMenuShortcut hotkeyId="TOGGLE_SIDEBAR" />
			</DropdownMenuItem>
			<DropdownMenuSeparator />
		</>
	);
}
