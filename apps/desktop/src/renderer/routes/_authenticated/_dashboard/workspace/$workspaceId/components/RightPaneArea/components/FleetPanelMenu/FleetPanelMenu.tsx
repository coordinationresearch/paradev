import { Trans, useLingui } from "@lingui/react/macro";
import type { WorkspaceStore } from "@superset/panes";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { useRunAfterMenuClose } from "@superset/ui/hooks/use-run-after-menu-close";
import {
	HEADER_PILL_CLASS,
	HEADER_PILL_ICON_BUTTON_CLASS,
} from "@superset/ui/lib/header-pill";
import {
	Columns2,
	Ellipsis,
	History,
	Maximize2,
	Minimize2,
	PanelRight,
	Plus,
	TerminalIcon,
} from "lucide-react";
import { HotkeyMenuShortcut } from "renderer/components/HotkeyMenuShortcut";
import { pageTabsOf } from "renderer/routes/_authenticated/_dashboard/fleet/utils/newestPage";
import { openPaneMenu } from "renderer/routes/_authenticated/_dashboard/fleet/utils/openPaneMenu";
import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import type { PaneViewerData } from "../../../../types";
import { NEW_TAB_PANE } from "../../../RightPaneNewTab";
import { CloudPageItems } from "./components/CloudPageItems";
import { cloudPageOf } from "./utils/cloudPageOf";

interface FleetPanelMenuProps {
	store: StoreApi<WorkspaceStore<PaneViewerData>>;
	isFullScreen: boolean;
	onToggleFullScreen: () => void;
	onHide: () => void;
}

/** What had a button of its own above the right panel. */
export function FleetPanelMenu({
	store,
	isFullScreen,
	onToggleFullScreen,
	onHide,
}: FleetPanelMenuProps) {
	const { t } = useLingui();
	const { runAfterClose, onCloseAutoFocus } = useRunAfterMenuClose();
	const addTab = () => store.getState().addTab({ panes: [NEW_TAB_PANE] });
	const splitRight = () => {
		const active = store.getState().getActivePane();
		if (!active) return;
		store.getState().splitPane({
			tabId: active.tabId,
			paneId: active.pane.id,
			position: "right",
			newPane: NEW_TAB_PANE,
		});
	};
	const openActiveMenu = () => {
		const active = store.getState().getActivePane();
		if (active) openPaneMenu(active.pane.id);
	};
	const isTerminal = useStore(
		store,
		(state) => state.getActivePane()?.pane.kind === "terminal",
	);
	const isPage = useStore(store, ({ tabs, activeTabId }) =>
		pageTabsOf(tabs).some(({ tabId }) => tabId === activeTabId),
	);

	const activeTab = useStore(store, ({ tabs, activeTabId }) =>
		tabs.find(({ id }) => id === activeTabId),
	);
	const cloudPage = cloudPageOf(activeTab);

	return (
		<div className={HEADER_PILL_CLASS}>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<button
						type="button"
						aria-label={t({ message: "Panel actions" })}
						className={HEADER_PILL_ICON_BUTTON_CLASS}
					>
						<Ellipsis className="size-4" strokeWidth={1.5} />
					</button>
				</DropdownMenuTrigger>
				<DropdownMenuContent
					align="end"
					className="min-w-56"
					onCloseAutoFocus={onCloseAutoFocus}
				>
					{cloudPage && (
						<CloudPageItems page={cloudPage} runAfterClose={runAfterClose} />
					)}
					<DropdownMenuItem onSelect={() => runAfterClose(addTab)}>
						<Plus className="size-4" />
						<Trans>New Page or Tab</Trans>
					</DropdownMenuItem>
					<DropdownMenuItem onSelect={() => runAfterClose(splitRight)}>
						<Columns2 className="size-4" />
						<Trans>Split Right</Trans>
					</DropdownMenuItem>
					{isTerminal && (
						<DropdownMenuItem onSelect={() => runAfterClose(openActiveMenu)}>
							<TerminalIcon className="size-4" />
							<Trans>Terminal Sessions</Trans>
						</DropdownMenuItem>
					)}
					{isPage && (
						<DropdownMenuItem onSelect={() => runAfterClose(openActiveMenu)}>
							<History className="size-4" />
							<Trans>Version History</Trans>
						</DropdownMenuItem>
					)}
					<DropdownMenuSeparator />
					<DropdownMenuItem onSelect={() => runAfterClose(onToggleFullScreen)}>
						{isFullScreen ? (
							<Minimize2 className="size-4" />
						) : (
							<Maximize2 className="size-4" />
						)}
						{isFullScreen ? (
							<Trans>Exit Full Screen</Trans>
						) : (
							<Trans>Full Screen</Trans>
						)}
						<HotkeyMenuShortcut hotkeyId="TOGGLE_RIGHT_PANE_FULL_SCREEN" />
					</DropdownMenuItem>
					<DropdownMenuItem onSelect={() => runAfterClose(onHide)}>
						<PanelRight className="size-4" />
						<Trans>Hide Panel</Trans>
						<HotkeyMenuShortcut hotkeyId="TOGGLE_SIDEBAR" />
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
	);
}
