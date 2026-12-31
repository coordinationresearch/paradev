import { cn } from "@superset/ui/utils";
import { DashboardSidebarCollapsible } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarCollapsible";
import { DashboardSidebarSectionHeader } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarSectionHeader";
import { DashboardSidebarWorkspaceItem } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarWorkspaceItem";
import { QUEUE_ROW_ATTRIBUTE } from "../../../../utils/activeRowScroll";
import { showMoreLabel } from "../../../../utils/cleanRows";
import type { KindHeader } from "../../../../utils/kindHeaders";
import { useHeaderOpenMark } from "../../../../utils/openMark";
import type { FolderStage } from "../../../../utils/orderSidebar";
import type { KindRow } from "../../../../utils/queueKinds";
import { ShownStageProvider } from "../../../../utils/shownStageContext";
import {
	FLEET_SECTION_GAP,
	fleetSectionRowClass,
} from "../../../../utils/sidebarLayout";
import { KIND_LABEL } from "../../../../utils/stageCounts";
import { FleetKindIcon } from "../../../FleetKindIcon";
import { FleetSectionLabel } from "../../../FleetSectionLabel";
import { FleetShowMoreButton } from "../../../FleetShowMoreButton";

/** One heading of One list and the sessions under it. */
export function FleetQueueKind({
	kind,
	shown,
	total,
	least,
	count,
	stageOf,
	isFolded,
	isFirstOpen,
	onFold,
	onShowMore,
	onWorkspaceHover,
}: Omit<KindHeader, "shown"> & {
	shown: readonly KindRow[];
	/** How many it has with the ones behind "Show N more". */
	total: number;
	/** How many show while that is folded. */
	least: number;
	/** What each session's stage is now, which a row about to move already says. */
	stageOf: ReadonlyMap<string, FolderStage>;
	onFold: () => void;
	onShowMore: () => void;
	onWorkspaceHover: (workspaceId: string) => void | Promise<void>;
}) {
	const label = KIND_LABEL[kind];
	const openMark = useHeaderOpenMark(isFolded, shown, "queue");
	const more = showMoreLabel(total, shown.length, least);
	return (
		<div
			className={cn("[&_[data-fleet-row-prefix]]:hidden", FLEET_SECTION_GAP)}
		>
			<div
				data-fleet-kind={kind}
				data-fleet-section-start={isFirstOpen ? "queue" : undefined}
			>
				<DashboardSidebarSectionHeader
					label={count === null ? label : `${label} ${count}`}
					className={fleetSectionRowClass()}
					fleetOpen={isFolded ? openMark : undefined}
					fleetLabel={(chevron) => (
						<FleetSectionLabel
							section={isFirstOpen ? "queue" : undefined}
							icon={<FleetKindIcon kind={kind} />}
							label={label}
							counts={count === null ? undefined : { stages: [], total: count }}
							hoverIcon={chevron}
						/>
					)}
					isCollapsed={isFolded}
					onToggle={onFold}
				/>
			</div>
			<DashboardSidebarCollapsible isCollapsed={isFolded}>
				{shown.map(({ id, workspace }) => (
					<div key={id} {...{ [QUEUE_ROW_ATTRIBUTE]: id }}>
						<ShownStageProvider value={stageOf.get(id) ?? null}>
							<DashboardSidebarWorkspaceItem
								workspace={workspace}
								indentation="top-level"
								pinnedContext={workspace}
								onHoverCardOpen={onWorkspaceHover}
							/>
						</ShownStageProvider>
					</div>
				))}
				{more && <FleetShowMoreButton label={more} onClick={onShowMore} />}
			</DashboardSidebarCollapsible>
		</div>
	);
}
