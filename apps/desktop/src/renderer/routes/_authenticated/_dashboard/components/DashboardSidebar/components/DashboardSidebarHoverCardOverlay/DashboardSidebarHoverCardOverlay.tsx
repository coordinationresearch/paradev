import { Popover, PopoverAnchor, PopoverContent } from "@superset/ui/popover";
import type { RefObject } from "react";
import { useEffect, useRef, useState } from "react";
import { useDiffStats } from "renderer/hooks/host-service/useDiffStats";
import { useDevWorkspaceCreator } from "renderer/hooks/useDevWorkspaceCreator";
import { FleetSessionCard } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetSessionCard";
import { useCardKeys } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useCardKeys";
import { useFleetSaid } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useFleetSaid";
import { useRowStage } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useRowStage";
import { fleetCardClass } from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetCardClass";
import { hoverCardHasNews } from "renderer/routes/_authenticated/_dashboard/fleet/utils/hoverCardHasNews";
import { useDashboardSidebarHover } from "../../providers/DashboardSidebarHoverProvider";
import { DashboardSidebarWorkspaceHoverCardContent } from "../DashboardSidebarWorkspaceItem/components/DashboardSidebarWorkspaceHoverCardContent";
import { DevChatLink } from "../DashboardSidebarWorkspaceItem/components/DashboardSidebarWorkspaceHoverCardContent/components/DevChatLink";
import "./DashboardSidebarHoverCardOverlay.css";

type Measurable = { getBoundingClientRect(): DOMRect };

export function DashboardSidebarHoverCardOverlay({
	children,
}: {
	children: React.ReactNode;
}) {
	const {
		hoveredId,
		anchorElement,
		payload,
		contextMenuOpen,
		hoverCardSuppressed,
		cancelClose,
		requestClose,
		forceClose,
		setCardElement,
		holdCard,
	} = useDashboardSidebarHover();

	const virtualRef = useRef<Measurable | null>(null);
	virtualRef.current = anchorElement;

	const said = useFleetSaid(payload?.workspace ?? null);
	const stage = useRowStage(payload?.workspace ?? null);
	const creator = useDevWorkspaceCreator(payload?.workspace.id ?? "");
	const open =
		hoveredId !== null &&
		payload !== null &&
		(stage !== null ||
			hoverCardHasNews(payload.workspace, said, !!creator?.chatId)) &&
		!contextMenuOpen &&
		!hoverCardSuppressed;
	const diffStats = useDiffStats(hoveredId ?? "", { live: false });

	// Suppress the transform transition until Radix has placed the popover at
	// its real anchor — otherwise the initial jump from the off-screen measuring
	// position (translate(0, -200%)) gets animated.
	const [hasPositioned, setHasPositioned] = useState(false);
	const frameRef = useRef<number | null>(null);
	useEffect(() => {
		if (!open) {
			setHasPositioned(false);
			return;
		}
		const first = requestAnimationFrame(() => {
			frameRef.current = requestAnimationFrame(() => setHasPositioned(true));
		});
		frameRef.current = first;
		return () => {
			if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
		};
	}, [open]);

	// Register the rendered card element so the hover provider can read its
	// live bounding box (not a cached snapshot — the popover has a CSS
	// entrance transition, so its rect keeps changing after it mounts) when
	// computing the safe-triangle gap between a trigger row and this card.
	// Gated on `hasPositioned`, not just `open` — Radix doesn't insert the
	// content node into the DOM until a frame or two after `open` flips true.
	const contentRef = useRef<HTMLDivElement | null>(null);
	useEffect(() => {
		setCardElement(open && hasPositioned ? contentRef.current : null);
		return () => setCardElement(null);
	}, [open, hasPositioned, setCardElement]);

	const hasKeys = useCardKeys({
		cardRef: contentRef,
		row: anchorElement,
		openId: open && stage ? hoveredId : null,
		onClose: forceClose,
	});

	// Fleet: the user types in the card, so the keyboard goes back where it was after.
	const focusedBefore = useRef<Element | null>(null);

	return (
		<Popover
			open={open}
			onOpenChange={(nextOpen) => {
				if (!nextOpen) forceClose();
			}}
		>
			{children}
			<PopoverAnchor virtualRef={virtualRef as RefObject<Measurable>} />
			{payload && (
				<PopoverContent
					ref={contentRef}
					side="right"
					align="start"
					className={`group/card ${fleetCardClass(stage !== null, said)}`}
					data-keys={hasKeys ? "on" : undefined}
					data-dashboard-sidebar-hover-card={hasPositioned ? "ready" : ""}
					onOpenAutoFocus={(event) => {
						event.preventDefault();
						focusedBefore.current = document.activeElement;
					}}
					onCloseAutoFocus={(event) => {
						event.preventDefault();
						if (document.activeElement !== document.body) return;
						if (focusedBefore.current instanceof HTMLElement)
							focusedBefore.current.focus({ preventScroll: true });
					}}
					// Fleet: useCardKeys closes it, and only while the keyboard is the card's.
					onEscapeKeyDown={(event) => {
						if (stage) event.preventDefault();
					}}
					onPointerEnter={cancelClose}
					onPointerLeave={() => {
						if (hoveredId) requestClose(hoveredId);
					}}
				>
					{stage ? (
						<FleetSessionCard
							workspace={payload.workspace}
							stage={stage}
							said={said}
							onOpen={payload.onOpen}
							onArchive={payload.onArchive}
							onHold={holdCard}
							onClose={forceClose}
							devChatLink={<DevChatLink workspaceId={payload.workspace.id} />}
						/>
					) : (
						<DashboardSidebarWorkspaceHoverCardContent
							workspace={payload.workspace}
							diffStats={diffStats}
							said={said}
							onEditBranchClick={payload.onEditBranchClick}
							devChatLink={<DevChatLink workspaceId={payload.workspace.id} />}
						/>
					)}
				</PopoverContent>
			)}
		</Popover>
	);
}
