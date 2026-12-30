import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import {
	HEADER_ICON_BUTTON_CLASS,
	HEADER_ICON_STROKE_WIDTH,
} from "@superset/ui/lib/header-controls";
import { Popover, PopoverContent, PopoverTrigger } from "@superset/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import { useState } from "react";
import {
	LuChevronRight,
	LuFolderPlus,
	LuMenu,
	LuPlus,
	LuSearch,
} from "react-icons/lu";
import { TbSmartHome } from "react-icons/tb";
import { useFrameStackStore } from "renderer/commandPalette";
import { useHotkeyDisplay } from "renderer/hotkeys";
import { AddProjectMenuItems } from "renderer/routes/_authenticated/_dashboard/components/AddProjectMenuItems";
import { RailAlertDot } from "renderer/routes/_authenticated/_dashboard/components/NavigationRail/components/RailAlertDot";
import { RailUsage } from "renderer/routes/_authenticated/_dashboard/components/NavigationRail/components/RailUsage";
import { useRailDestinations } from "renderer/routes/_authenticated/_dashboard/components/NavigationRail/hooks/useRailDestinations";
import { ParadevAnywhereButton } from "renderer/routes/_authenticated/_dashboard/components/ParadevAnywhereButton";
import { OrganizationDropdown } from "renderer/routes/_authenticated/_dashboard/components/TopBar/components/OrganizationDropdown";
import { useDashboardNavigation } from "renderer/routes/_authenticated/_dashboard/hooks/useDashboardNavigation";
import { useOpenNewWorkspaceInViewedProject } from "renderer/routes/_authenticated/_dashboard/hooks/useOpenNewWorkspaceInViewedProject";
import { FleetMenuRow } from "../FleetMenuRow";

/** Under this window width, a panel beside the menu would run past the window's edge. */
const BESIDE_MIN_WIDTH = 760;

/**
 * Everything upstream's left rail holds, behind one button in the title bar
 * (the user, 2026-12-18: "can even be a popover I just don't really use it at
 * all much"). It reads the rail's own destinations, so one upstream adds shows
 * up here too. The button carries the rail's alert dot.
 */
export function FleetMenu() {
	const [isOpen, setIsOpen] = useState(false);
	const [isNarrow, setIsNarrow] = useState(false);
	const navigation = useDashboardNavigation();
	const destinations = useRailDestinations(navigation);
	const openNewWorkspace = useOpenNewWorkspaceInViewedProject();
	const setPaletteOpen = useFrameStackStore((state) => state.setOpen);
	const newShortcut = useHotkeyDisplay("NEW_WORKSPACE").text;
	const searchShortcut = useHotkeyDisplay("OPEN_COMMAND_PALETTE").text;
	const alert = destinations.find((destination) => destination.alertLabel);
	const label = alert?.alertLabel ? `Menu: ${alert.alertLabel}` : "Menu";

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
							aria-label={label}
							data-fleet-menu=""
							className={cn(
								"no-drag relative aria-expanded:bg-fill-hover aria-expanded:text-foreground",
								HEADER_ICON_BUTTON_CLASS,
							)}
						>
							<LuMenu
								className="size-4"
								strokeWidth={HEADER_ICON_STROKE_WIDTH}
							/>
							{alert && (
								<RailAlertDot
									className={cn("absolute top-1 right-1", alert.alertClassName)}
								/>
							)}
						</button>
					</PopoverTrigger>
				</TooltipTrigger>
				<TooltipContent side="bottom">{label}</TooltipContent>
			</Tooltip>
			<PopoverContent
				align="start"
				sideOffset={6}
				collisionPadding={8}
				// The palette and the dialogs opened from here take the focus.
				onCloseAutoFocus={(event) => event.preventDefault()}
				data-fleet-menu-content=""
				className="w-60 p-1"
			>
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
					>
						<AddProjectMenuItems />
					</DropdownMenuContent>
				</DropdownMenu>
				<div className="-mx-1 my-1 h-px bg-border" />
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
						label={destination.alertLabel ?? destination.label}
						isActive={destination.isActive}
						onClick={closeThen(destination.onClick)}
					>
						{destination.alertLabel && (
							<RailAlertDot className={destination.alertClassName} />
						)}
					</FleetMenuRow>
				))}
				<div className="-mx-1 mt-1 flex items-center gap-1 border-t px-1 pt-1">
					<RailUsage />
					<div className="ml-auto flex items-center gap-1">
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
