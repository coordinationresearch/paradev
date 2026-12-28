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
import { type ComponentProps, type ComponentType, useState } from "react";
import { HiOutlineBarsArrowDown } from "react-icons/hi2";
import {
	LuChevronRight,
	LuFolderPlus,
	LuMenu,
	LuPlus,
	LuSearch,
} from "react-icons/lu";
import { TbSmartHome } from "react-icons/tb";
import { useFrameStackStore } from "renderer/commandPalette";
import { useUserPreferences } from "renderer/hooks/useUserPreferences";
import { useHotkeyDisplay } from "renderer/hotkeys";
import { AddProjectMenuItems } from "renderer/routes/_authenticated/_dashboard/components/AddProjectMenuItems";
import { DashboardSidebarProjectsSortMenu } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarWorkspacesHeader/components/DashboardSidebarProjectsSortMenu";
import { RailAlertDot } from "renderer/routes/_authenticated/_dashboard/components/NavigationRail/components/RailAlertDot";
import { RailUsage } from "renderer/routes/_authenticated/_dashboard/components/NavigationRail/components/RailUsage";
import { useRailDestinations } from "renderer/routes/_authenticated/_dashboard/components/NavigationRail/hooks/useRailDestinations";
import { ParadevAnywhereButton } from "renderer/routes/_authenticated/_dashboard/components/ParadevAnywhereButton";
import { OrganizationDropdown } from "renderer/routes/_authenticated/_dashboard/components/TopBar/components/OrganizationDropdown";
import { useDashboardNavigation } from "renderer/routes/_authenticated/_dashboard/hooks/useDashboardNavigation";
import { useOpenNewWorkspaceInViewedProject } from "renderer/routes/_authenticated/_dashboard/hooks/useOpenNewWorkspaceInViewedProject";

/** Under this window width, a panel beside the menu would run past the window's edge. */
const BESIDE_MIN_WIDTH = 760;

interface RowProps extends ComponentProps<"button"> {
	icon: ComponentType<{ className?: string; strokeWidth?: number }>;
	isIconFilled?: boolean;
	isActive?: boolean;
	label: string;
	shortcut?: string;
}

function Row({
	icon: Icon,
	isIconFilled = false,
	isActive = false,
	label,
	shortcut,
	children,
	...props
}: RowProps) {
	return (
		<button
			type="button"
			aria-current={isActive ? "page" : undefined}
			className={cn(
				"flex h-8 w-full items-center gap-2 rounded-sm px-2 text-left text-sm outline-none transition-colors hover:bg-fill-hover focus-visible:bg-fill-hover",
				isActive && "bg-fill-selected",
			)}
			{...props}
		>
			<Icon
				className="size-4 shrink-0 text-muted-foreground"
				{...(isIconFilled ? {} : { strokeWidth: HEADER_ICON_STROKE_WIDTH })}
			/>
			<span className="truncate">{label}</span>
			{children}
			{shortcut && shortcut !== "Unassigned" && (
				<span className="ml-auto text-muted-foreground text-xs">
					{shortcut}
				</span>
			)}
		</button>
	);
}

/**
 * Everything upstream's left rail holds, behind one button in the title bar
 * (the user, 2026-12-18: "can even be a popover I just don't really use it at
 * all much"). It reads the rail's own destinations, so one upstream adds shows
 * up here too. The button carries the rail's alert dot.
 */
export function FleetMenu() {
	const [isOpen, setIsOpen] = useState(false);
	const {
		preferences,
		setSidebarProjectSortMode,
		setSidebarProjectHostFilter,
	} = useUserPreferences();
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
								"no-drag relative data-[state=open]:bg-fill-hover data-[state=open]:text-foreground",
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
				<Row
					icon={LuPlus}
					label="New Workspace"
					shortcut={newShortcut}
					onClick={closeThen(() => openNewWorkspace())}
				/>
				<Row
					icon={LuSearch}
					label="Search"
					shortcut={searchShortcut}
					onClick={closeThen(() => setPaletteOpen(true))}
				/>
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Row icon={LuFolderPlus} label="Add project">
							<LuChevronRight className="ml-auto size-3.5 text-muted-foreground" />
						</Row>
					</DropdownMenuTrigger>
					<DropdownMenuContent
						side={isNarrow ? "bottom" : "right"}
						align="start"
					>
						<AddProjectMenuItems />
					</DropdownMenuContent>
				</DropdownMenu>
				<DashboardSidebarProjectsSortMenu
					sortMode={preferences.sidebarProjectSortMode}
					onSortModeChange={setSidebarProjectSortMode}
					hostFilter={preferences.sidebarProjectHostFilter}
					onHostFilterChange={setSidebarProjectHostFilter}
					fleetSide={isNarrow ? "bottom" : "right"}
					fleetTrigger={
						<Row icon={HiOutlineBarsArrowDown} label="Sort and filter">
							<LuChevronRight className="ml-auto size-3.5 text-muted-foreground" />
						</Row>
					}
				/>
				<div className="-mx-1 my-1 h-px bg-border" />
				<Row
					icon={TbSmartHome}
					label="Home"
					isActive={navigation.isHomeOpen}
					onClick={closeThen(navigation.openHome)}
				/>
				{destinations.map((destination) => (
					<Row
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
					</Row>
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
