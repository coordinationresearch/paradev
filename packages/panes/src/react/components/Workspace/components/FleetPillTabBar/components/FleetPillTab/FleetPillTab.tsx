import { Trans, useLingui } from "@lingui/react/macro";
import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuSeparator,
	ContextMenuTrigger,
} from "@superset/ui/context-menu";
import { useRunAfterMenuClose } from "@superset/ui/hooks/use-run-after-menu-close";
import { headerPillItemClassName } from "@superset/ui/lib/header-pill";
import { cn } from "@superset/ui/utils";
import { PencilIcon, XIcon } from "lucide-react";
import { type ReactNode, useCallback, useState } from "react";
import { useDrag, useDrop } from "react-dnd";
import type { Tab } from "../../../../../../../types";
import { usePaneAreaFocused } from "../../../../../../hooks/usePaneAreaFocused";
import type { PaneRegistry, TabClick } from "../../../../../../types";
import { useNarrowTabTitle, useTabTitle } from "../../../../utils/useTabTitle";
import { PANE_DRAG_TYPE } from "../../../Tab/components/Pane/components/PaneHeader";
import { TAB_DRAG_TYPE } from "../../../TabBar/components/TabItem";
import { TabRenameInput } from "../../../TabBar/components/TabItem/components/TabRenameInput";

interface FleetPillTabProps<TData> {
	tab: Tab<TData>;
	tabs: Tab<TData>[];
	store: unknown;
	registry: PaneRegistry<TData>;
	index: number;
	isActive: boolean;
	isPreview: boolean;
	icon: ReactNode;
	accessory: ReactNode;
	detail: ReactNode;
	onSelect: (tabId: string) => void;
	onClose: (tabId: string) => void;
	onCloseOthers: (tabId: string) => void;
	onCloseAll: () => void;
	onRename?: (tabId: string, title: string | undefined) => void;
	onClick?: (tab: Tab<TData>, click: TabClick) => void;
}

/**
 * A tab as wide as its title and detail. Its mark (the icon, or a dot for
 * something new) leads it, and gives its place to the close button under the
 * pointer, so the detail at the end is never covered.
 */
export function FleetPillTab<TData>({
	tab,
	tabs,
	store,
	registry,
	index,
	isActive,
	isPreview,
	icon,
	accessory,
	detail,
	onSelect,
	onClose,
	onCloseOthers,
	onCloseAll,
	onRename,
	onClick,
}: FleetPillTabProps<TData>) {
	const { t } = useLingui();
	const isAreaFocused = usePaneAreaFocused();
	const title = useTabTitle(tab, tabs, registry);
	const shortTitle = useNarrowTabTitle(title, tab, tabs, registry);
	const [draft, setDraft] = useState<string | null>(null);
	const { runAfterClose, onCloseAutoFocus } = useRunAfterMenuClose();

	const saveDraft = () => {
		const next = draft?.trim() ?? "";
		if (next !== title) onRename?.(tab.id, next || undefined);
		setDraft(null);
	};

	const [{ isDragging }, connectDrag] = useDrag(
		() => ({
			type: TAB_DRAG_TYPE,
			item: { tabId: tab.id, index, store },
			collect: (monitor) => ({ isDragging: monitor.isDragging() }),
		}),
		[tab.id, index, store],
	);
	const [{ isPaneOver }, connectPaneDrop] = useDrop(
		() => ({
			accept: PANE_DRAG_TYPE,
			hover: () => {
				if (!isActive) onSelect(tab.id);
			},
			collect: (monitor) => ({ isPaneOver: monitor.isOver() }),
		}),
		[isActive, onSelect, tab.id],
	);
	const setRef = useCallback(
		(node: HTMLDivElement | null) => {
			connectDrag(node);
			connectPaneDrop(node);
		},
		[connectDrag, connectPaneDrop],
	);

	return (
		<ContextMenu>
			<ContextMenuTrigger asChild>
				{/* biome-ignore lint/a11y/noStaticElementInteractions: clicking a tab selects it */}
				{/* biome-ignore lint/a11y/useKeyWithClickEvents: shortcuts walk the tabs, as in TabItem */}
				<div
					ref={setRef}
					data-tab-active={isActive || undefined}
					title={title}
					className={cn(
						headerPillItemClassName(isActive),
						"group/pill-tab relative whitespace-nowrap pr-2.5 pl-1",
						isActive ? "max-w-72" : "max-w-44",
						isActive && !isAreaFocused && "text-foreground/80",
						isActive &&
							"in-data-keyboard-on-pane:inset-ring-[1.5px] in-data-keyboard-on-pane:inset-ring-(--chat-agent)",
						isPaneOver && "bg-primary/10",
						isDragging && "opacity-30",
					)}
					onClick={() => {
						onSelect(tab.id);
						onClick?.(tab, { wasActive: isActive });
					}}
					onAuxClick={(event) => {
						if (event.button !== 1) return;
						event.preventDefault();
						onClose(tab.id);
					}}
				>
					<span
						data-tab-mark=""
						className="relative z-10 flex size-4 shrink-0 items-center justify-center [&:not(:has(>span:not(:empty)))]:w-1"
					>
						<span className="peer pointer-events-none flex items-center justify-center leading-none empty:hidden group-hover/pill-tab:opacity-0">
							{accessory}
						</span>
						<span className="pointer-events-none flex items-center justify-center leading-none group-hover/pill-tab:opacity-0 peer-[:not(:empty)]:hidden">
							{icon}
						</span>
						<button
							type="button"
							aria-label={t({ message: `Close ${title}` })}
							className="absolute inset-y-0 left-0 flex w-4 items-center justify-center rounded-full text-muted-foreground opacity-0 hover:text-foreground focus-visible:opacity-100 group-hover/pill-tab:opacity-100"
							onClick={(event) => {
								event.stopPropagation();
								onClose(tab.id);
							}}
							onMouseDown={(event) => {
								event.preventDefault();
								event.stopPropagation();
							}}
						>
							<XIcon className="size-2.5" strokeWidth={2.5} />
						</button>
					</span>
					{draft === null ? (
						// biome-ignore lint/a11y/noStaticElementInteractions: the context menu has Rename for the keyboard
						<span
							className={cn(
								"ml-0.5 min-w-0 truncate",
								isPreview && "italic",
								"group-hover/pill-tab:[[data-tab-mark]:not(:has(>span:not(:empty)))+&]:[mask-image:linear-gradient(to_right,transparent_10px,black_22px)]",
							)}
							onDoubleClick={onRename ? () => setDraft(title) : undefined}
						>
							{shortTitle}
						</span>
					) : (
						<TabRenameInput
							className="field-sizing-content h-[18px] min-w-16 max-w-full rounded border border-ring bg-transparent px-1 text-foreground text-xs outline-none"
							maxLength={64}
							onCancel={() => setDraft(null)}
							onChange={setDraft}
							onSubmit={saveDraft}
							value={draft}
						/>
					)}
					{detail}
				</div>
			</ContextMenuTrigger>
			<ContextMenuContent onCloseAutoFocus={onCloseAutoFocus}>
				{onRename && (
					<>
						<ContextMenuItem
							onSelect={() => runAfterClose(() => setDraft(title))}
						>
							<PencilIcon className="mr-2 size-4" />
							<Trans>Rename</Trans>
						</ContextMenuItem>
						<ContextMenuSeparator />
					</>
				)}
				<ContextMenuItem onSelect={() => onClose(tab.id)}>
					<XIcon className="mr-2 size-4" />
					<Trans>Close</Trans>
				</ContextMenuItem>
				<ContextMenuItem onSelect={() => onCloseOthers(tab.id)}>
					<Trans>Close Others</Trans>
				</ContextMenuItem>
				<ContextMenuItem onSelect={onCloseAll}>
					<Trans>Close All</Trans>
				</ContextMenuItem>
			</ContextMenuContent>
		</ContextMenu>
	);
}
