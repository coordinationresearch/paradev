import { Popover, PopoverContent, PopoverTrigger } from "@superset/ui/popover";
import { useRef, useState } from "react";
import { LuChevronRight, LuSlidersHorizontal } from "react-icons/lu";
import { useUserPreferences } from "renderer/hooks/useUserPreferences";
import { useHotkeyDisplay } from "renderer/hotkeys";
import { DashboardSidebarProjectsSortMenu } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarWorkspacesHeader/components/DashboardSidebarProjectsSortMenu";
import { useGridToggle } from "../../hooks/useGridToggle";
import {
	type SidebarView,
	sidebarView,
	useFleetSettings,
} from "../../utils/fleetSettings";
import { FleetMenuRow } from "../FleetMenuRow";
import { FleetAlwaysShow } from "./components/FleetAlwaysShow";
import { FleetSections } from "./components/FleetSections";
import { RowHeightRow } from "./components/RowHeightRow";
import { SidebarPicture } from "./components/SidebarPicture";
import { SwitchRow } from "./components/SwitchRow";

const VIEWS: readonly [SidebarView, string][] = [
	["projects", "By project"],
	["list", "One list"],
	["all", "All"],
];

/**
 * What the sidebar and the main area show, in one popover beside the header's
 * menu.
 */
export function FleetViewRow({
	side,
	onLeave,
}: {
	side: "right" | "bottom";
	/** After a choice that leaves the sidebar, so the menu closes too. */
	onLeave?: () => void;
}) {
	const [isOpen, setIsOpen] = useState(false);
	const closedByEscape = useRef(false);
	const view = useFleetSettings(sidebarView);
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

	return (
		<Popover open={isOpen} onOpenChange={setIsOpen}>
			<PopoverTrigger asChild>
				<FleetMenuRow icon={LuSlidersHorizontal} label="View">
					<LuChevronRight className="ml-auto size-3.5 text-muted-foreground" />
				</FleetMenuRow>
			</PopoverTrigger>
			<PopoverContent
				side={side}
				pointer={false}
				align="start"
				sideOffset={6}
				collisionPadding={8}
				onOpenAutoFocus={(event) => {
					// Focus on the first view draws a ring there, whichever view is picked.
					event.preventDefault();
					if (event.currentTarget instanceof HTMLElement)
						event.currentTarget.focus();
				}}
				onEscapeKeyDown={() => {
					closedByEscape.current = true;
				}}
				onCloseAutoFocus={(event) => {
					// Focus put back by code draws a ring, even after a mouse press.
					if (!closedByEscape.current) event.preventDefault();
					closedByEscape.current = false;
				}}
				className="max-h-(--radix-popover-content-available-height) w-72 overflow-y-auto p-1"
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
								<span className="mb-1 block rounded-[12px] border border-border bg-background transition-colors group-hover:border-muted-foreground/60 peer-checked:border-foreground peer-checked:ring-1 peer-checked:ring-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
									<SidebarPicture view={value} />
								</span>
								<span className="whitespace-nowrap text-muted-foreground transition-colors group-has-checked:text-foreground">
									{name}
								</span>
							</label>
						))}
					</div>
				</fieldset>
				<FleetSections />
				<FleetAlwaysShow />
				<div className="my-1 h-px bg-border" />
				<SwitchRow
					label="Grid of sessions"
					shortcut="⌘⇧F"
					checked={grid.isShown}
					onCheckedChange={() => {
						setIsOpen(false);
						onLeave?.();
						grid.toggle();
					}}
				/>
				<RowHeightRow />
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
