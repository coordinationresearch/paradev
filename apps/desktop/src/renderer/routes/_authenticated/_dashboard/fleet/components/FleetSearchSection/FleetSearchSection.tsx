import { CommandGroup } from "@superset/ui/command";
import { WorkspaceSwitcherRow } from "renderer/commandPalette/ui/WorkspaceList/components/WorkspaceSwitcherRow";
import { useSwitchToWorkspace } from "renderer/commandPalette/ui/WorkspaceList/hooks/useSwitchToWorkspace";
import type { SwitcherRow } from "renderer/commandPalette/ui/WorkspaceList/utils/bucketWorkspaces";
import type { AccessibleV2Workspace } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import { useGridSwapStore } from "../../utils/gridSwap";
import { repeatedNames } from "../../utils/repeatedNames";
import { FleetKeys } from "../FleetKeys";

/** One group of sessions in ⌘K. The first carries the list's keys, as the launcher's does. */
export function FleetSearchSection({
	heading,
	rows,
	from,
	query,
	detail,
}: {
	heading: string;
	rows: SwitcherRow<AccessibleV2Workspace>[];
	/** How many sessions are listed above it. */
	from: number;
	query: string;
	detail: "none" | "project" | "full";
}) {
	const switchTo = useSwitchToWorkspace("palette");
	const isSwapping = useGridSwapStore((state) => state.isOn);
	if (rows.length === 0) return null;
	const repeated = repeatedNames(rows.map((row) => row.workspace));
	return (
		<CommandGroup
			heading={
				<span className="flex items-center justify-between gap-3">
					<span className="truncate">{heading}</span>
					{from === 0 && (
						<span
							aria-hidden
							className="flex shrink-0 items-center gap-1.5 font-normal"
						>
							<FleetKeys keys={isSwapping ? "⌘↩" : ">"} />
							{isSwapping ? "full size" : "commands"}
						</span>
					)}
				</span>
			}
		>
			{rows.map((row, index) => (
				<WorkspaceSwitcherRow
					key={row.workspace.id}
					workspace={row.workspace}
					isCurrent={row.isCurrent}
					query={query}
					said={row.said}
					detail={repeated.has(row.workspace.id) ? "full" : detail}
					number={from + index + 1}
					onSelect={() =>
						switchTo(row, from + index, {
							searched: query.length > 0,
							hold: false,
						})
					}
				/>
			))}
		</CommandGroup>
	);
}
