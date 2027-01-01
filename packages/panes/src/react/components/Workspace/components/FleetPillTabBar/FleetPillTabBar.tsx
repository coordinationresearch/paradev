import {
	HEADER_PILL_CLASS,
	HEADER_PILL_SLOT_CLASS,
} from "@superset/ui/lib/header-pill";
import { OverflowFadeContainer } from "@superset/ui/overflow-fade-container";
import { cn } from "@superset/ui/utils";
import {
	type ReactNode,
	type Ref,
	useCallback,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { useDrop } from "react-dnd";
import type { StoreApi } from "zustand/vanilla";
import type { WorkspaceStore } from "../../../../../core/store";
import {
	transferPaneToNewTab,
	transferTabToIndex,
} from "../../../../../core/transfer";
import type { Tab } from "../../../../../types";
import type { PaneRegistry, TabClick } from "../../../../types";
import { PANE_DRAG_TYPE } from "../Tab/components/Pane/components/PaneHeader";
import { TAB_DRAG_TYPE } from "../TabBar/components/TabItem";
import { FleetPillTab } from "./components/FleetPillTab";
import { FoldedTabsMenu } from "./components/FoldedTabsMenu";
import { useTabsThatFit } from "./hooks/useTabsThatFit";
import { insertIndexAt, scrollLeftToShow } from "./utils/slotGeometry";

const FADE_WIDTH = 16;

type TabDragItem = { tabId: string; store?: unknown };
type PaneDragItem = { paneId: string; store?: unknown };

interface FleetPillTabBarProps<TData> {
	className?: string;
	headerSlotRef?: Ref<HTMLDivElement>;
	store: StoreApi<WorkspaceStore<TData>>;
	tabs: Tab<TData>[];
	registry: PaneRegistry<TData>;
	activeTabId: string | null;
	hidesTabs?: (tabs: Tab<TData>[]) => boolean;
	foldsTabs?: boolean;
	onSelectTab: (tabId: string) => void;
	onCloseTab: (tabId: string) => void;
	onCloseOtherTabs: (tabId: string) => void;
	onCloseAllTabs: () => void;
	onRenameTab?: (tabId: string, title: string | undefined) => void;
	onTabClick?: (tab: Tab<TData>, click: TabClick) => void;
	isPreviewTab?: (tab: Tab<TData>) => boolean;
	onReorderTab: (tabId: string, toIndex: number) => void;
	onMovePaneToNewTab: (paneId: string, toIndex: number) => void;
	renderTabIcon?: (tab: Tab<TData>) => ReactNode;
	renderTabDetail?: (
		tab: Tab<TData>,
		state: { isActive: boolean },
	) => ReactNode;
	renderTabBarLeading?: () => ReactNode;
	renderTabBarTrailing?: () => ReactNode;
	renderTabAccessory?: (tab: Tab<TData>) => ReactNode;
}

function slotsOf(track: HTMLElement): HTMLElement[] {
	return [
		...track.querySelectorAll<HTMLElement>(
			":scope > [data-tab-slot]:not([data-folded])",
		),
	];
}

/**
 * The tab bar with no ground of its own (`tabBarStyle: "pills"`): the tabs
 * share one pill, sized to their names, that scrolls sideways and keeps the
 * open tab in view. The space between the pills drags the window.
 * Leading content with `data-clears-center` in it keeps the tabs left of the
 * bar's middle, where something below reaches up into the bar.
 * With `foldsTabs` nothing scrolls: the first tabs, with no room, are in a menu.
 */
export function FleetPillTabBar<TData>({
	className,
	headerSlotRef,
	store,
	tabs,
	registry,
	activeTabId,
	hidesTabs,
	foldsTabs = false,
	onSelectTab,
	onCloseTab,
	onCloseOtherTabs,
	onCloseAllTabs,
	onRenameTab,
	onTabClick,
	isPreviewTab,
	onReorderTab,
	onMovePaneToNewTab,
	renderTabIcon,
	renderTabDetail,
	renderTabBarLeading,
	renderTabBarTrailing,
	renderTabAccessory,
}: FleetPillTabBarProps<TData>) {
	const rowRef = useRef<HTMLDivElement>(null);
	const trackRef = useRef<HTMLDivElement>(null);
	const menuRef = useRef<HTMLButtonElement>(null);
	const insertIndexRef = useRef<number | null>(null);
	const [insertLineLeft, setInsertLineLeft] = useState<number | null>(null);
	const showsTabs = tabs.length > 0 && !hidesTabs?.(tabs);
	const tabOrder = tabs.map((tab) => tab.id).join(" ");
	const folded = useTabsThatFit({
		rowRef,
		trackRef,
		menuRef,
		tabIds: tabOrder,
		activeTabId,
		enabled: foldsTabs && showsTabs,
	});

	// biome-ignore lint/correctness/useExhaustiveDependencies: a new order moves the open tab
	useLayoutEffect(() => {
		const track = trackRef.current;
		const scroller = track?.parentElement;
		if (!track || !scroller || !activeTabId) return;
		const openSlot = () => {
			const open = track.querySelector<HTMLElement>("[data-tab-active]");
			const slot = open?.closest<HTMLElement>("[data-tab-slot]");
			return slot ? { left: slot.offsetLeft, width: slot.offsetWidth } : null;
		};
		const leftToShow = (fade: number) => {
			const slot = openSlot();
			if (!slot) return null;
			const { scrollLeft, clientWidth } = scroller;
			return scrollLeftToShow(slot, { scrollLeft, width: clientWidth, fade });
		};
		let isRevealing = false;
		const reveal = (behavior: ScrollBehavior) => {
			const left = leftToShow(FADE_WIDTH);
			if (left === null) return;
			isRevealing = true;
			scroller.scrollTo({ left, behavior });
		};
		reveal("smooth");
		let width = scroller.clientWidth;
		let place = openSlot();
		let wasInView = true;
		const isMoved = () => {
			const now = openSlot();
			return now?.left !== place?.left || now?.width !== place?.width;
		};
		const onScroll = () => {
			if (!isRevealing && !isMoved()) wasInView = leftToShow(0) === null;
		};
		const endReveal = () => {
			isRevealing = false;
		};
		const onScrollEnd = () => {
			const isShort = isRevealing && leftToShow(0) !== null;
			endReveal();
			// A smooth scroll finishes at its old target when a tab widens meanwhile.
			if (isShort) reveal("instant");
			else onScroll();
		};
		scroller.addEventListener("scroll", onScroll);
		scroller.addEventListener("scrollend", onScrollEnd);
		scroller.addEventListener("wheel", endReveal, { passive: true });
		scroller.addEventListener("pointerdown", endReveal);
		const observer = new ResizeObserver(() => {
			const isResized = scroller.clientWidth !== width;
			const follows = wasInView && isMoved();
			width = scroller.clientWidth;
			place = openSlot();
			if (isResized || follows) reveal("instant");
		});
		observer.observe(scroller);
		for (const slot of slotsOf(track)) observer.observe(slot);
		return () => {
			observer.disconnect();
			scroller.removeEventListener("scroll", onScroll);
			scroller.removeEventListener("scrollend", onScrollEnd);
			scroller.removeEventListener("wheel", endReveal);
			scroller.removeEventListener("pointerdown", endReveal);
		};
	}, [activeTabId, tabOrder, showsTabs]);

	const [{ isOver }, connectDrop] = useDrop(
		() => ({
			accept: [TAB_DRAG_TYPE, PANE_DRAG_TYPE],
			hover: (_item: TabDragItem | PaneDragItem, monitor) => {
				const offset = monitor.getClientOffset();
				if (!offset) return;
				const track = trackRef.current;
				const slots = track ? slotsOf(track) : [];
				const index = insertIndexAt(
					offset.x,
					slots.map((slot) => slot.getBoundingClientRect()),
				);
				const last = slots.at(-1);
				const before = slots[index]?.dataset.tabSlot;
				insertIndexRef.current = before
					? Number(before)
					: last
						? Number(last.dataset.tabSlot) + 1
						: 0;
				setInsertLineLeft(
					slots[index]?.offsetLeft ??
						(last ? last.offsetLeft + last.offsetWidth : 0),
				);
			},
			drop: (item: TabDragItem | PaneDragItem, monitor) => {
				const toIndex = insertIndexRef.current;
				if (toIndex === null) return;
				insertIndexRef.current = null;
				setInsertLineLeft(null);
				const isPane = monitor.getItemType() === PANE_DRAG_TYPE;
				const source = item.store as typeof store | undefined;
				if (source && source !== store) {
					if (isPane && "paneId" in item) {
						const { paneId } = item;
						transferPaneToNewTab({ source, target: store, paneId, toIndex });
					} else if ("tabId" in item) {
						const { tabId } = item;
						transferTabToIndex({ source, target: store, tabId, toIndex });
					}
					return;
				}
				if (isPane && "paneId" in item) {
					onMovePaneToNewTab(item.paneId, toIndex);
					return;
				}
				if (!("tabId" in item)) return;
				const from = tabs.findIndex((tab) => tab.id === item.tabId);
				if (from === -1) return;
				onReorderTab(item.tabId, from < toIndex ? toIndex - 1 : toIndex);
			},
			collect: (monitor) => ({ isOver: monitor.isOver() }),
		}),
		[store, tabs, onReorderTab, onMovePaneToNewTab],
	);
	if (!isOver && insertIndexRef.current !== null) {
		insertIndexRef.current = null;
		if (insertLineLeft !== null) setInsertLineLeft(null);
	}
	const setRootRef = useCallback(
		(node: HTMLDivElement | null) => {
			connectDrop(node);
		},
		[connectDrop],
	);

	return (
		<div
			ref={setRootRef}
			className={cn(
				"group/root-tabs flex h-full min-w-0 items-center gap-1.5 px-1.5",
				className,
			)}
		>
			<div
				ref={rowRef}
				className={cn(
					"flex h-full min-w-0 items-center gap-1.5 has-[[data-clears-center]]:max-w-[calc(50%-2rem)]",
					foldsTabs && "flex-1",
				)}
			>
				{renderTabBarLeading?.()}
				{showsTabs && (
					<div
						className={cn(HEADER_PILL_CLASS, "min-w-14 shrink overflow-hidden")}
					>
						{foldsTabs && (
							<FoldedTabsMenu
								ref={menuRef}
								folded={tabs.filter(({ id }) => folded.has(id)).reverse()}
								tabs={tabs}
								registry={registry}
								renderIcon={renderTabIcon}
								renderAccessory={renderTabAccessory}
								renderDetail={renderTabDetail}
								onSelect={onSelectTab}
							/>
						)}
						<OverflowFadeContainer
							observeChildren
							fadeEdges={["left", "right"]}
							className="hide-scrollbar min-w-0 overflow-x-auto overflow-y-hidden rounded-full [--fade-edge-size:1rem]"
						>
							<div ref={trackRef} className="relative flex w-max items-center">
								{tabs.map((tab, index) => {
									const isActive = tab.id === activeTabId;
									const isFolded = folded.has(tab.id);
									return (
										<div
											key={tab.id}
											data-tab-slot={index}
											data-folded={isFolded || undefined}
											inert={isFolded}
											className={cn(
												"w-max shrink-0 px-px",
												isFolded && "invisible absolute",
											)}
										>
											<FleetPillTab
												tab={tab}
												tabs={tabs}
												store={store}
												registry={registry}
												index={index}
												isActive={isActive}
												isPreview={isPreviewTab?.(tab) ?? false}
												icon={renderTabIcon?.(tab)}
												accessory={renderTabAccessory?.(tab)}
												detail={renderTabDetail?.(tab, { isActive })}
												onSelect={onSelectTab}
												onClose={onCloseTab}
												onCloseOthers={onCloseOtherTabs}
												onCloseAll={onCloseAllTabs}
												onRename={onRenameTab}
												onClick={onTabClick}
											/>
										</div>
									);
								})}
								{insertLineLeft !== null && (
									<div
										className="pointer-events-none absolute inset-y-1 z-10 w-0.5 rounded-full bg-primary"
										style={{ left: insertLineLeft }}
									/>
								)}
							</div>
						</OverflowFadeContainer>
					</div>
				)}
				{foldsTabs && <div className="drag h-full min-w-2 flex-1" />}
			</div>
			{!foldsTabs && <div className="drag h-full min-w-2 flex-1" />}
			<div
				ref={headerSlotRef}
				data-tab-bar-header=""
				className={cn(
					HEADER_PILL_SLOT_CLASS,
					"max-w-1/2 gap-0.5 overflow-hidden empty:hidden",
				)}
			/>
			{renderTabBarTrailing && (
				<div
					data-tab-bar-end=""
					className="flex h-full shrink-0 items-center gap-1.5"
				>
					{renderTabBarTrailing()}
				</div>
			)}
		</div>
	);
}
