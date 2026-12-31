import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";
import { useHostWorkspacesSelector } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { queueStage, readName, STAGE_ICON } from "../../utils/queue";
import { shortTag } from "../../utils/rowName";
import { FleetMarkIcon } from "../FleetMarkIcon";
import { FleetRowTime } from "../FleetRowTime";
import { liveWords } from "./utils/liveWords";

/**
 * A link to a session, as its sidebar row draws it: its stage, its name and its
 * time, all of them now and not when the message was written. The words the
 * agent gave the link stay, without a stage or time they may carry. An archived
 * session waits on nobody, so its link is only its name.
 */
export function FleetSessionLinkLabel({
	workspaceId,
	children,
}: {
	workspaceId: string;
	/** Nothing where the link shows only its address. */
	children?: ReactNode;
}) {
	const workspace = useHostWorkspacesSelector(({ findWorkspace }) =>
		findWorkspace(workspaceId),
	);
	if (!workspace) return children || <Trans>Workspace</Trans>;
	const { priority, title, tag } = readName(workspace.name);
	const words = children ? liveWords(children) : title;
	if (workspace.archivedAt != null) return words;
	const stage = queueStage(workspace);
	const { head, tone } = shortTag(tag);
	return (
		<>
			{priority && (
				<FleetMarkIcon
					priority={priority}
					className="mr-1 inline-block size-[0.85em] align-[-0.06em]"
				/>
			)}
			{stage && (
				<span data-fleet-stage={stage}>{`${STAGE_ICON[stage]}\u00a0`}</span>
			)}
			{words}
			<FleetRowTime
				head={head}
				tone={tone}
				className="ml-1.5 font-normal text-[0.9em]"
			/>
		</>
	);
}
