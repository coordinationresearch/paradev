import {
	HEADER_ICON_BUTTON_CLASS,
	HEADER_ICON_STROKE_WIDTH,
} from "@superset/ui/lib/header-controls";
import { Popover, PopoverContent, PopoverTrigger } from "@superset/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import { useRef, useState } from "react";
import { LuChevronRight, LuSlidersHorizontal } from "react-icons/lu";
import { useUserPreferences } from "renderer/hooks/useUserPreferences";
import { useHotkey, useHotkeyDisplay } from "renderer/hotkeys";
import { DashboardSidebarProjectsSortMenu } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarWorkspacesHeader/components/DashboardSidebarProjectsSortMenu";
import { useGridToggle } from "../../hooks/useGridToggle";
import { useFleetSettings } from "../../utils/fleetSettings";
import { FleetMenuRow } from "../FleetMenuRow";
import { FleetAlwaysShow } from "./components/FleetAlwaysShow";
import { SidebarPicture, type SidebarView } from "./components/SidebarPicture";
import { SwitchRow } from "./components/SwitchRow";

const VIEWS: readonly [SidebarView, string][] = [
	["projects", "By project"],
	["list", "One list"],
	["all", "All"],
];

/**
 * What the sidebar and the main area show, in one popover.
 * Lit while the sidebar leaves sessions out, which By project doesn't: its
 * counts have them all.
 */
export function FleetViewButton() {
	const [isOpen, setIsOpen] = useState(false);
	const closedByEscape = useRef(false);
	const isClean = useFleetSettings((state) => state.isClean);
	const toggleClean = useFleetSettings((state) => state.toggleClean);
	const layout = useFleetSettings((state) => state.cleanLayout);
	const pickView = useFleetSettings((state) => state.pickView);
	const showsMacs = useFleetSettings((state) => state.showsMacs);
	const setShowsMacs = useFleetSettings((state) => state.setShowsMacs);
	const sticksHeaders = useFleetSettings((state) => state.sticksHeaders);
	const setSticksHeaders = useFleetSettings((state) => state.setSticksHeaders);
	const grid = useGridToggle();
	const {
		preferences: { sidebarProjectSortMode, sidebarProjectHostFilter },
		setSidebarProjectSortMode,
		setSidebarProjectHostFilter,
	} = useUserPreferences();
	const cleanShortcut = useHotkeyDisplay("FLEET_CLEAN").text;
	useHotkey("FLEET_CLEAN", (event) => {
		if (!event.repeat) toggleClean();
	});
	const view = isClean ? layout : "all";
	const isFiltered = view === "list" || sidebarProjectHostFilter !== "all";

	return (
		<Popover open={isOpen} onOpenChange={setIsOpen}>
			<Tooltip delayDuration={300}>
				<TooltipTrigger asChild>
					<PopoverTrigger asChild>
						<button
							type="button"
							aria-label={isFiltered ? "View, filtered" : "View"}
							className={cn(
								HEADER_ICON_BUTTON_CLASS,
								"no-drag aria-expanded:bg-fill-hover aria-expanded:text-foreground",
								isFiltered && "bg-fill-selected text-foreground",
							)}
						>
							<LuSlidersHorizontal
								className="size-4"
								strokeWidth={HEADER_ICON_STROKE_WIDTH}
							/>
						</button>
					</PopoverTrigger>
				</TooltipTrigger>
				<TooltipContent side="bottom">View</TooltipContent>
			</Tooltip>
			<PopoverContent
				align="start"
				sideOffset={6}
				collisionPadding={8}
				onEscapeKeyDown={() => {
					closedByEscape.current = true;
				}}
				onCloseAutoFocus={(event) => {
					// Focus put back by code draws a ring, even after a mouse press.
					if (!closedByEscape.current) event.preventDefault();
					closedByEscape.current = false;
				}}
				className="w-72 p-1"
			>
				<fieldset>
					<legend className="sr-only">Sidebar</legend>
					<div
						aria-hidden
						className="flex justify-between px-2 pt-1.5 pb-1 text-muted-foreground text-xs"
					>
						Sidebar
						{cleanShortcut !== "Unassigned" && <span>{cleanShortcut}</span>}
					</div>
					<div className="grid grid-cols-3 gap-1.5 px-2 pb-1.5">
						{VIEWS.map(([value, name]) => (
							<label key={value} className="group text-center text-[11px]">
								<input
									type="radio"
									name="fleet-sidebar-view"
									value={value}
									checked={view === value}
									onChange={() => pickView(value)}
									className="peer sr-only"
								/>
								<span className="mb-1 block rounded-md border border-border bg-background transition-colors group-hover:border-muted-foreground/60 peer-checked:border-foreground peer-checked:ring-1 peer-checked:ring-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
									<SidebarPicture view={value} />
								</span>
								<span className="whitespace-nowrap text-muted-foreground transition-colors group-has-checked:text-foreground">
									{name}
								</span>
							</label>
						))}
					</div>
				</fieldset>
				<FleetAlwaysShow />
				<div className="-mx-1 my-1 h-px bg-border" />
				<SwitchRow
					label="Grid of sessions"
					shortcut="⌘⇧F"
					checked={grid.isShown}
					onCheckedChange={() => {
						setIsOpen(false);
						grid.toggle();
					}}
				/>
				<SwitchRow
					label="Show Macs"
					checked={showsMacs}
					onCheckedChange={setShowsMacs}
				/>
				<SwitchRow
					label="Sticky headers"
					checked={sticksHeaders}
					onCheckedChange={setSticksHeaders}
				/>
				<DashboardSidebarProjectsSortMenu
					sortMode={sidebarProjectSortMode}
					onSortModeChange={setSidebarProjectSortMode}
					hostFilter={sidebarProjectHostFilter}
					onHostFilterChange={setSidebarProjectHostFilter}
					fleetSide="right"
					fleetTrigger={
						<FleetMenuRow label="Sort and filter">
							<LuChevronRight className="ml-auto size-3.5 text-muted-foreground" />
						</FleetMenuRow>
					}
				/>
			</PopoverContent>
		</Popover>
	);
}
