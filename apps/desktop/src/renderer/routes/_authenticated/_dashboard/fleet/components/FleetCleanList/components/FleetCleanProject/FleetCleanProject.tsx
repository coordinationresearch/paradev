import { cn } from "@superset/ui/utils";
import { type MouseEvent, useMemo } from "react";
import { HiChevronRight } from "react-icons/hi2";
import { getProjectChildrenWorkspaces } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/projectChildren";
import type { CleanViewProject } from "../../../../hooks/useCleanView";
import { useFleetSettings } from "../../../../utils/fleetSettings";
import { useHeaderOpenMark } from "../../../../utils/openMark";
import { filedStages } from "../../../../utils/priorityRows";
import { FLEET_INACTIVE } from "../../../../utils/projectTiers";
import {
	FLEET_ICON_SLOT_CLASS,
	FLEET_SECTION_GAP,
	fleetProjectRowClass,
} from "../../../../utils/sidebarLayout";
import {
	type HeaderStage,
	stageCountsRecord,
} from "../../../../utils/stageCounts";
import { FleetCleanProjectIcon } from "../../../FleetCleanProjectIcon";
import { FleetProjectNumber } from "../../../FleetProjectNumber";
import { FleetStageCounts } from "../../../FleetStageCounts";
import { FleetCleanRows } from "../FleetCleanRows";

/**
 * A project in clean mode: its name and its counts over the rows it shows. A
 * count shows or folds that stage's rows,
 * and the name closes and opens the project.
 * With no row to show it is one faint line.
 */
export function FleetCleanProject({
	project,
	lists,
	counts,
	switches,
	hasRows,
	hasOwnRows,
	isOpen,
	isWhole,
	onWorkspaceHover,
}: CleanViewProject & {
	onWorkspaceHover: (workspaceId: string) => void | Promise<void>;
}) {
	const toggleStage = useFleetSettings((state) => state.toggleCleanStage);
	const pressProject = useFleetSettings((state) => state.pressCleanProject);
	const rows = useMemo(
		() => getProjectChildrenWorkspaces(project.children),
		[project.children],
	);
	const stageOf = useMemo(() => filedStages([project]), [project]);
	const openMark = useHeaderOpenMark(false, rows);
	const toggle = () => pressProject(project.id, hasOwnRows);
	const press = (event: MouseEvent, stage: HeaderStage) => {
		event.stopPropagation();
		toggleStage(project.id, stage);
	};
	return (
		<div data-fleet-clean-project={project.id} className={FLEET_SECTION_GAP}>
			{/* biome-ignore lint/a11y/useSemanticElements: it holds the counts, which are buttons of their own. */}
			<div
				role="button"
				tabIndex={0}
				aria-label={project.name}
				aria-expanded={isOpen}
				data-fleet-whole={isWhole || undefined}
				data-fleet-project={project.id}
				data-fleet-quiet={rows.length === 0 || undefined}
				data-fleet-glide=""
				data-fleet-open={openMark}
				onClick={toggle}
				onKeyDown={(event) => {
					if (event.key !== "Enter" && event.key !== " ") return;
					event.preventDefault();
					if (!event.repeat) toggle();
				}}
				className={cn(
					"group mx-2 flex items-center gap-1 rounded-md pr-1 pl-2",
					fleetProjectRowClass(
						hasRows || rows.length > 0 ? null : FLEET_INACTIVE,
						openMark !== undefined,
					),
				)}
			>
				<div
					className={cn(
						"flex shrink-0 items-center justify-center",
						FLEET_ICON_SLOT_CLASS,
					)}
				>
					<div className="group-hover:hidden">
						<FleetCleanProjectIcon project={project} />
					</div>
					<HiChevronRight
						className={cn(
							"hidden size-4 text-muted-foreground group-hover:block",
							isOpen && "rotate-90",
						)}
					/>
					<FleetProjectNumber id={project.id} />
				</div>
				<span className="min-w-8 shrink-[100000] truncate">{project.name}</span>
				<FleetStageCounts
					data-fleet-stats={JSON.stringify(stageCountsRecord(counts))}
					counts={counts}
					onStage={press}
					switches={switches}
				/>
			</div>
			{lists.map(({ id, rows, more }) => (
				<FleetCleanRows
					key={id}
					rows={rows}
					more={more}
					stageOf={stageOf}
					onWorkspaceHover={onWorkspaceHover}
				/>
			))}
		</div>
	);
}
