import { HEADER_PILL_BUTTONS_CLASS } from "@superset/ui/lib/header-pill";
import { cn } from "@superset/ui/utils";
import { useEffect, useLayoutEffect, useRef } from "react";
import { ZoomStable } from "renderer/components/ZoomStable";
import { useZoomFactor } from "renderer/hooks/useZoomFactor";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { electronTrpcClient } from "renderer/lib/trpc-client";
import { FleetBrand } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetBrand";
import { FleetGridButton } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetGridButton";
import { FleetMenu } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetMenu";
import { FleetRelaunchButton } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetRelaunchButton";
import { useFleetGlass } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useFleetGlass";
import { useFleetRows } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useFleetRows";
import {
	FLEET_SCREEN_CLASS,
	FLEET_SIDEBAR_HEAD_CLASS,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/flatShell";
import {
	setTitleBarOverlayColor,
	useResolvedTheme,
} from "renderer/stores/theme";
import { useWorkspaceSidebarStore } from "renderer/stores/workspace-sidebar-state";
import { TITLE_BAR_OVERLAY_HEIGHT } from "shared/constants";
import { FLEET_TITLE_BAR_HEIGHT } from "shared/fleet-title-bar";
import { toHex } from "shared/themes/utils";
import {
	useTitleBarSideWidth,
	useTitleBarSlots,
} from "../../providers/TitleBarSlotsProvider";
import { AppMenuButton } from "../AppMenuButton";
import { NAVIGATION_RAIL_WIDTH } from "../NavigationRail";
import { OfflineBadge } from "../OfflineBadge";
import { SidebarToggle } from "../SidebarToggle";
import {
	WINDOW_CONTROLS_INSET_WIDTH,
	WindowControlsInset,
} from "../WindowControlsInset";
import { NewWorkspaceButton } from "./components/NewWorkspaceButton";
import { UpdateButton } from "./components/UpdateButton";
import { WorkspaceSwitcherButton } from "./components/WorkspaceSwitcherButton";
import { shellFrameColor } from "./utils/shellFrameColor";

const ROW_HEIGHT = FLEET_TITLE_BAR_HEIGHT;
/** The 3px gaps above and below the row's 28px controls, so it covers none of them. */
const EDGE_DRAG_HEIGHT = 3;

/**
 * The window's top row: the sidebar's own top, then the open screen's tab bar
 * above the content card, with the right pane's tab bar above the right pane.
 * Each part has the ground of what is under it and no line between, so the row
 * reads as their top edge.
 * Over a workspace the row has no ground at all:
 * its content runs to the window's top behind the bars' pills.
 *
 * On macOS the row keeps a constant physical height under page zoom, so its
 * controls stay in line with the fixed window buttons; the tab slots
 * counter-zoom their content to match.
 */
export function TitleBar() {
	const {
		setMain,
		setSide,
		mainClaims,
		contentCard,
		isOverContent,
		setRowHeight,
	} = useTitleBarSlots();
	const leadingRef = useRef<HTMLDivElement>(null);
	const sideWidth = useTitleBarSideWidth();
	const { data: platform } = electronTrpc.window.getPlatform.useQuery();
	const isMac = platform === undefined || platform === "darwin";
	const zoomFactor = useZoomFactor();
	const isListPanelCollapsed = useWorkspaceSidebarStore((state) =>
		state.isCollapsed(),
	);
	const theme = useResolvedTheme();
	useFleetGlass();
	useFleetRows();

	// The Windows/Linux window controls are painted by the window, so they take
	// this row's colour and height only while the row is on screen.
	const { background, foreground } = theme.ui;
	useEffect(() => {
		const setOverlay = (color: string, symbolColor: string, height: number) =>
			electronTrpcClient.window.setTitleBarOverlay
				.mutate({
					color: toHex(color),
					symbolColor: toHex(symbolColor),
					height,
				})
				.catch((error: unknown) => {
					console.warn("[TitleBar] window controls overlay not updated", error);
				});
		setTitleBarOverlayColor((ui) =>
			shellFrameColor(ui.background, ui.foreground),
		);
		setOverlay(shellFrameColor(background, foreground), foreground, ROW_HEIGHT);
		return () => {
			setTitleBarOverlayColor(null);
			setOverlay(background, foreground, TITLE_BAR_OVERLAY_HEIGHT);
		};
	}, [background, foreground]);
	useEffect(() => {
		const leading = leadingRef.current;
		if (!contentCard || !leading) return;
		const align = () => {
			leading.style.width = `${contentCard.getBoundingClientRect().left}px`;
		};
		align();
		const observer = new ResizeObserver(align);
		observer.observe(contentCard);
		return () => {
			observer.disconnect();
			leading.style.width = "";
		};
	}, [contentCard]);
	const rowHeight = `${isMac ? ROW_HEIGHT / zoomFactor : ROW_HEIGHT}px`;
	useLayoutEffect(() => setRowHeight(rowHeight), [rowHeight, setRowHeight]);
	const ground = isOverContent ? undefined : FLEET_SCREEN_CLASS;
	const slotStyle = isMac
		? {
				zoom: 1 / zoomFactor,
			}
		: undefined;

	return (
		<div
			className={cn("relative h-[34px] shrink-0", isOverContent && "z-30")}
			style={{ height: rowHeight }}
		>
			<div className="hide-scrollbar flex h-full items-stretch overflow-x-auto [--header-tab-selected:var(--fill-selected)] [&:has([data-pane-area=center][inert])_[data-title-side]]:border-l-0">
				<div
					ref={leadingRef}
					className={cn(
						"flex min-w-min items-stretch",
						isListPanelCollapsed ? ground : FLEET_SIDEBAR_HEAD_CLASS,
					)}
				>
					{isMac ? (
						<div className="drag flex shrink-0 items-center">
							<ZoomStable enabled>
								<FleetBrand isPill={isListPanelCollapsed && isOverContent} />
							</ZoomStable>
						</div>
					) : (
						<>
							<div
								className="drag h-full shrink-0"
								style={{ width: "env(titlebar-area-x, 0px)" }}
							/>
							<div
								className="flex shrink-0 items-center justify-center"
								style={{ width: NAVIGATION_RAIL_WIDTH }}
							>
								<AppMenuButton />
							</div>
						</>
					)}
					<div className="drag h-full min-w-1 flex-1" />
					<div className="flex shrink-0 items-center">
						<ZoomStable
							enabled={isMac}
							className={cn(
								"flex items-center gap-0.5",
								isListPanelCollapsed && isOverContent
									? HEADER_PILL_BUTTONS_CLASS
									: "pr-[3px]",
							)}
						>
							{!isMac && <SidebarToggle />}
							<FleetRelaunchButton />
							<FleetMenu hasView={!isListPanelCollapsed} />
							{isListPanelCollapsed && <FleetGridButton />}
							{isListPanelCollapsed && <WorkspaceSwitcherButton />}
							{isListPanelCollapsed && <NewWorkspaceButton />}
							<OfflineBadge />
							<UpdateButton />
						</ZoomStable>
					</div>
				</div>
				<div
					className={cn(
						"flex min-w-0 flex-1 overflow-hidden",
						ground,
						mainClaims === 0 && "hidden",
					)}
				>
					<div
						ref={setMain}
						className="@container/fleet-bar flex h-full min-w-0 flex-1"
						style={slotStyle}
					/>
				</div>
				{mainClaims === 0 && (
					<div className={cn("drag h-full min-w-0 flex-1", ground)} />
				)}
				<div
					data-title-side=""
					className={cn(
						"flex min-w-0 overflow-hidden",
						ground,
						!isOverContent && "border-border border-l",
						sideWidth === null && "hidden",
					)}
					style={
						sideWidth === null
							? undefined
							: {
									flex: `0 1 max(0px, calc(${sideWidth}px - ${WINDOW_CONTROLS_INSET_WIDTH}))`,
								}
					}
				>
					<div
						ref={setSide}
						className="flex h-full min-w-0 flex-1"
						style={slotStyle}
					/>
				</div>
				<WindowControlsInset inTitleBar />
			</div>
			{/* After the row, so they win over the no-drag controls they cross. */}
			<div
				className="drag absolute inset-x-0 top-0 z-10"
				style={{ height: EDGE_DRAG_HEIGHT / (isMac ? zoomFactor : 1) }}
			/>
			<div
				className="drag absolute inset-x-0 bottom-0 z-10"
				style={{ height: EDGE_DRAG_HEIGHT / (isMac ? zoomFactor : 1) }}
			/>
		</div>
	);
}
