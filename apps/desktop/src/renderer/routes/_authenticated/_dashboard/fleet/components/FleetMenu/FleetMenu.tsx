import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import {
	HEADER_ICON_STROKE_WIDTH,
	HEADER_MENU_BUTTON_CLASS,
	HEADER_MENU_CLASS,
} from "@superset/ui/lib/header-controls";
import { Popover, PopoverContent, PopoverTrigger } from "@superset/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import { useRef, useState } from "react";
import {
	LuChevronRight,
	LuEllipsis,
	LuFolderPlus,
	LuPlus,
	LuSearch,
} from "react-icons/lu";
import { TbSmartHome } from "react-icons/tb";
import { useFrameStackStore } from "renderer/commandPalette";
import { useUserPreferences } from "renderer/hooks/useUserPreferences";
import { useHotkey, useHotkeyDisplay } from "renderer/hotkeys";
import { AddProjectMenuItems } from "renderer/routes/_authenticated/_dashboard/components/AddProjectMenuItems";
import { RailAlertDot } from "renderer/routes/_authenticated/_dashboard/components/NavigationRail/components/RailAlertDot";
import { RailUsage } from "renderer/routes/_authenticated/_dashboard/components/NavigationRail/components/RailUsage";
import { useRailDestinations } from "renderer/routes/_authenticated/_dashboard/components/NavigationRail/hooks/useRailDestinations";
import { ParadevAnywhereButton } from "renderer/routes/_authenticated/_dashboard/components/ParadevAnywhereButton";
import { OrganizationDropdown } from "renderer/routes/_authenticated/_dashboard/components/TopBar/components/OrganizationDropdown";
import { useDashboardNavigation } from "renderer/routes/_authenticated/_dashboard/hooks/useDashboardNavigation";
import { useOpenNewWorkspaceInViewedProject } from "renderer/routes/_authenticated/_dashboard/hooks/useOpenNewWorkspaceInViewedProject";
import { sidebarView, useFleetSettings } from "../../utils/fleetSettings";
import { FleetMenuRow } from "../FleetMenuRow";
import { FleetViewRow } from "../FleetViewRow";

/** Under this window width, a panel beside the menu would run past the window's edge. */
const BESIDE_MIN_WIDTH = 800;

/**
 * Everything upstream's left rail holds, behind one button in the title bar
 * (the user, 2026-12-18: "can even be a popover I just don't really use it at
 * all much"). It reads the rail's own destinations, so one upstream adds shows
 * up here too. The button carries the rail's alert dot, and is bright while the
 * open sidebar leaves sessions out, which By project doesn't: its counts have
 * them all. The sidebar's View is in it too, so the header has one ⋯ with no
 * ground.
 */
export function FleetMenu({ hasView }: { hasView: boolean }) {
	const [isOpen, setIsOpen] = useState(false);
	const [isNarrow, setIsNarrow] = useState(false);
	const closedByEscape = useRef(false);
	const navigation = useDashboardNavigation();
	const destinations = useRailDestinations(navigation);
	const openNewWorkspace = useOpenNewWorkspaceInViewedProject();
	const setPaletteOpen = useFrameStackStore((state) => state.setOpen);
	const newShortcut = useHotkeyDisplay("NEW_WORKSPACE").text;
	const searchShortcut = useHotkeyDisplay("OPEN_COMMAND_PALETTE").text;
	const alert = destinations.find((destination) => destination.alertLabel);
	const label = alert?.alertLabel ? `Menu: ${alert.alertLabel}` : "Menu";
	const isList = useFleetSettings((state) => sidebarView(state) === "list");
	const {
		preferences: { sidebarProjectHostFilter },
	} = useUserPreferences();
	const isFiltered = hasView && (isList || sidebarProjectHostFilter !== "all");
	const toggleClean = useFleetSettings((state) => state.toggleClean);
	useHotkey(
		"FLEET_CLEAN",
		(event) => {
			if (!event.repeat) toggleClean();
		},
		{ enabled: hasView },
	);

	// Read as the menu opens: the React Compiler keeps a read made while rendering.
	const handleOpenChange = (open: boolean) => {
		if (open) setIsNarrow(window.innerWidth < BESIDE_MIN_WIDTH);
		setIsOpen(open);
	};

	const closeThen = (action: () => unknown) => () => {
		setIsOpen(false);
		action();
	};

	return (
		<Popover open={isOpen} onOpenChange={handleOpenChange}>
			<Tooltip delayDuration={300}>
				<TooltipTrigger asChild>
					<PopoverTrigger asChild>
						<button
							type="button"
							aria-label={isFiltered ? `${label}, sidebar filtered` : label}
							data-fleet-menu=""
							className={cn(
								HEADER_MENU_BUTTON_CLASS,
								isFiltered && "text-foreground",
							)}
						>
							<span className="relative">
								<LuEllipsis
									className="size-4"
									strokeWidth={HEADER_ICON_STROKE_WIDTH}
								/>
								{alert && (
									<RailAlertDot
										className={cn(
											"absolute top-px -right-0.5",
											alert.alertClassName,
										)}
									/>
								)}
							</span>
						</button>
					</PopoverTrigger>
				</TooltipTrigger>
				<TooltipContent side="bottom">{label}</TooltipContent>
			</Tooltip>
			<PopoverContent
				align="start"
				sideOffset={6}
				collisionPadding={8}
				onEscapeKeyDown={() => {
					closedByEscape.current = true;
				}}
				onCloseAutoFocus={(event) => {
					// The palette and the dialogs opened from here take the focus.
					if (!closedByEscape.current) event.preventDefault();
					closedByEscape.current = false;
				}}
				data-fleet-menu-content=""
				className="flex max-h-(--radix-popover-content-available-height) w-[198px] flex-col p-0"
			>
				<div className="min-h-0 overflow-y-auto p-1">
					<FleetMenuRow
						icon={LuPlus}
						label="New Workspace"
						shortcut={newShortcut}
						onClick={closeThen(() => openNewWorkspace())}
					/>
					<FleetMenuRow
						icon={LuSearch}
						label="Search"
						shortcut={searchShortcut}
						onClick={closeThen(() => setPaletteOpen(true))}
					/>
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<FleetMenuRow icon={LuFolderPlus} label="Add project">
								<LuChevronRight className="ml-auto size-3.5 text-muted-foreground" />
							</FleetMenuRow>
						</DropdownMenuTrigger>
						<DropdownMenuContent
							side={isNarrow ? "bottom" : "right"}
							align="start"
							sideOffset={6}
							pointer={false}
							className={HEADER_MENU_CLASS}
						>
							<AddProjectMenuItems />
						</DropdownMenuContent>
					</DropdownMenu>
					{hasView && (
						<FleetViewRow
							side={isNarrow ? "bottom" : "right"}
							onLeave={() => setIsOpen(false)}
						/>
					)}
					<div className="my-1 h-px bg-border" />
					<FleetMenuRow
						icon={TbSmartHome}
						label="Home"
						isActive={navigation.isHomeOpen}
						onClick={closeThen(navigation.openHome)}
					/>
					{destinations.map((destination) => (
						<FleetMenuRow
							key={destination.id}
							icon={destination.icon}
							isIconFilled={destination.isIconFilled}
							label={destination.label}
							title={destination.alertLabel}
							isActive={destination.isActive}
							onClick={closeThen(destination.onClick)}
						>
							{destination.alertLabel && (
								<RailAlertDot className={destination.alertClassName} />
							)}
						</FleetMenuRow>
					))}
				</div>
				<div className="flex shrink-0 flex-wrap items-center border-t p-1">
					<RailUsage />
					<div className="ml-auto flex items-center">
						<ParadevAnywhereButton
							variant="rail"
							side={isNarrow ? "top" : "right"}
						/>
						<OrganizationDropdown variant="rail" />
					</div>
				</div>
			</PopoverContent>
		</Popover>
	);
}
