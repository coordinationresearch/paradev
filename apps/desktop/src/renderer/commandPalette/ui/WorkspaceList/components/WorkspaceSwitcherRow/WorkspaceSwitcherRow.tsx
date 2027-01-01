import { useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/react";
import { CommandItem } from "@superset/ui/command";
import { cn } from "@superset/ui/utils";
import type { MessageSnippet } from "main/lib/fleet-messages/find-messages";
import { FleetKeys } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetKeys";
import { FleetMacMark } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetMacMark";
import { FleetMarkedFace } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetMarkedFace";
import { FleetRowEnd } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetRowEnd";
import { FleetRowTime } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetRowTime";
import { FleetSaidLine } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetSaidLine";
import { readName } from "renderer/routes/_authenticated/_dashboard/fleet/utils/queue";
import { shortTag } from "renderer/routes/_authenticated/_dashboard/fleet/utils/rowName";
import { splitFace } from "renderer/routes/_authenticated/_dashboard/fleet/utils/sessionHead";
import { WorkspaceChecksDot } from "renderer/routes/_authenticated/_dashboard/workspaces/components/WorkspaceChecksDot";
import { WorkspaceProjectIcon } from "renderer/routes/_authenticated/_dashboard/workspaces/components/WorkspaceProjectIcon";
import type { AccessibleV2Workspace } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import { workspaceActivityAt } from "renderer/routes/_authenticated/_dashboard/workspaces/utils/sortWorkspaces";
import { CloudGlyph } from "renderer/routes/_authenticated/components/CloudGlyph";
import { PRIcon } from "renderer/screens/main/components/PRIcon/PRIcon";
import { MatchedText } from "../../../MatchedText";
import { WorkspaceSwitcherRowState } from "./components/WorkspaceSwitcherRowState";

/** The last row that ⌘ and a digit open. */
const LAST_NUMBER = 9;

interface WorkspaceSwitcherRowProps {
	workspace: AccessibleV2Workspace;
	isCurrent: boolean;
	query: string;
	/** Fleet: where the typed words were said, when the name lacks them. */
	said?: MessageSnippet;
	/** Fleet: whether the row says its project, and its branch and pull request too. */
	detail?: "none" | "project" | "full";
	/** Fleet: its place in a numbered list. ⌘ and the digit open the first nine. */
	number?: number;
	onSelect: () => void;
}

export function WorkspaceSwitcherRow({
	workspace,
	isCurrent,
	query,
	said,
	detail = "full",
	number,
	onSelect,
}: WorkspaceSwitcherRowProps) {
	const { t } = useLingui();
	const { formatAge } = useFormat();
	// Fleet: the name, mark and time are apart, as in the sidebar's row.
	const { priority, title: shownName, tag } = readName(workspace.name);
	const { face, rest } = priority
		? splitFace(shownName)
		: { face: null, rest: shownName };
	const { head, tone } = shortTag(tag);
	const projectName = workspace.projectName ?? t({ message: "Session" });
	const isUnread =
		workspace.agentStatus === "review" ||
		workspace.agentStatus === "failed" ||
		workspace.agentStatus === "permission";
	const hasKey = number !== undefined && number <= LAST_NUMBER;
	const showsBranch =
		detail === "full" &&
		workspace.type !== "session" &&
		workspace.branch.toLowerCase() !== workspace.name.toLowerCase();

	return (
		<CommandItem
			value={workspace.id}
			data-fleet-number={hasKey ? number : undefined}
			onSelect={onSelect}
			className={cn(
				"gap-2.5 text-[13px]",
				isCurrent ? "text-muted-foreground" : "text-foreground",
				said && "flex-wrap gap-y-0.5",
			)}
		>
			<WorkspaceProjectIcon
				projectName={projectName}
				iconUrl={workspace.projectIconUrl}
				size="sm"
				className="size-[18px] rounded-[4px] border-0 text-[9px]"
			/>
			<span className="flex min-w-0 flex-1 items-center justify-between gap-2">
				<span className={cn("flex min-w-0", isUnread && "font-semibold")}>
					{priority && (
						<FleetMarkedFace
							face={face && <MatchedText text={face} query={query} />}
							priority={priority}
						/>
					)}
					<span className="min-w-0 truncate">
						<MatchedText text={rest} query={query} />
					</span>
				</span>
				{/* Clips rather than overlapping the right cluster when the name takes the room. */}
				{detail !== "none" && (
					<span className="max-w-[55%] min-w-0 flex-[0_1_auto] truncate text-[11.5px] text-muted-foreground">
						{projectName}
						{showsBranch ? (
							<>
								{" · "}
								<MatchedText text={workspace.branch} query={query} />
							</>
						) : null}
					</span>
				)}
			</span>
			<span className="flex shrink-0 items-center gap-2.5">
				{workspace.pr && detail === "full" ? (
					<span
						title={workspace.pr.title}
						className="flex h-[18px] items-center gap-1 rounded-[6px] bg-foreground/[0.06] px-1.5 font-medium text-[11.5px] text-muted-foreground tabular-nums"
					>
						<PRIcon state={workspace.pr.state} className="size-3" />#
						{workspace.pr.prNumber}
						<WorkspaceChecksDot
							status={workspace.pr.checksStatus}
							checks={workspace.pr.checks}
						/>
					</span>
				) : null}
				{workspace.hostType === "cloud" ? (
					<CloudGlyph className="size-3.5 text-muted-foreground/70" />
				) : (
					<FleetMacMark {...workspace} />
				)}
				<FleetRowEnd
					time={
						<>
							<FleetRowTime head={head} tone={tone} className="text-[11.5px]" />
							{isCurrent || !head ? (
								<span className="text-[11.5px] text-muted-foreground tabular-nums">
									{isCurrent
										? t({ message: "Current" })
										: formatAge(workspaceActivityAt(workspace))}
								</span>
							) : null}
						</>
					}
					stage={
						<span className="flex size-4 shrink-0 items-center justify-center">
							<WorkspaceSwitcherRowState
								workspace={workspace}
								isCurrent={isCurrent}
							/>
						</span>
					}
				/>
				{number !== undefined && (
					<FleetKeys
						keys={`⌘${hasKey ? number : LAST_NUMBER}`}
						className={cn(!hasKey && "invisible")}
					/>
				)}
			</span>
			{said ? <FleetSaidLine said={said} /> : null}
		</CommandItem>
	);
}
