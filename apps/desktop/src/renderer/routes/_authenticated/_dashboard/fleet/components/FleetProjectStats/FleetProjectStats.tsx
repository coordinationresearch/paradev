import { type MouseEvent, useMemo, useRef } from "react";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { scrollUnderPins } from "../../utils/pinnedHeaders";
import {
	type CountedStage,
	stageCounts,
	stageCountsRecord,
	stageFolder,
} from "../../utils/stageCounts";
import { FleetStageCounts } from "../FleetStageCounts";

/** Long enough for a project or folder to finish opening (the sidebar's collapse runs 150ms). */
const OPEN_MS = 200;

/**
 * A project row's counts by stage, "✋2 🔥1 👀3", from the project's data
 *, open or closed. An ask stage holding a 🚨
 * or ⭐ row reads bold. A project with no staged workspace shows its total
 * instead.
 *
 * A click on a count opens the project and that stage's folder and scrolls to
 * the folder, or to the project where the stage has no
 * folder of its own.
 *
 * In a narrow sidebar the counts give way before the name: the ones that don't
 * fit wrap onto a hidden second line, so the last go first and none is cut.
 * The first two stay, and the title has them all.
 */
export function FleetProjectStats({
	project,
	onOpenProject,
	onOpenFolder,
}: {
	project: DashboardSidebarProject;
	onOpenProject: (projectId: string) => void;
	onOpenFolder: (sectionId: string) => void;
}) {
	const counts = useMemo(
		() => stageCounts(project.children),
		[project.children],
	);
	const ref = useRef<HTMLSpanElement>(null);
	if (counts.total === 0) return null;
	const jump = (event: MouseEvent, stage: CountedStage) => {
		event.stopPropagation();
		const folder = stageFolder(project.children, stage);
		const row = ref.current?.parentElement;
		// It toggles, so on an open project it would close it.
		if (project.isCollapsed) onOpenProject(project.id);
		if (folder?.isCollapsed) onOpenFolder(folder.id);
		const scroll = () => {
			const target = folder
				? document.querySelector(
						`[data-fleet-folder-id="${CSS.escape(folder.id)}"]`,
					)
				: row;
			if (target) scrollUnderPins(target);
		};
		setTimeout(scroll, OPEN_MS);
	};
	return (
		<FleetStageCounts
			ref={ref}
			data-fleet-stats={JSON.stringify(stageCountsRecord(counts))}
			counts={counts}
			onStage={jump}
		/>
	);
}
