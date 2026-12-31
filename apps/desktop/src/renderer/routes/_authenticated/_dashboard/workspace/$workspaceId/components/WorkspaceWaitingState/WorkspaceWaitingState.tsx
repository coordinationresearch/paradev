import { useLingui } from "@lingui/react/macro";
import { WaveSpinner } from "@superset/ui/atoms/WaveSpinner";
import { useKnownHosts } from "renderer/hooks/known-hosts/useKnownHosts";
import { useDelayElapsed } from "renderer/hooks/useDelayElapsed";
import { getWorkspaceDisplayName } from "renderer/utils/getWorkspaceDisplayName";
import { useMacGone } from "../../../../fleet/utils/goneMacs";
import { editableName } from "../../../../fleet/utils/sessionRename";
import { useWorkspace } from "../../../providers/WorkspaceProvider";

/** Longer than a healthy host takes to answer, so a normal open shows no flash. */
const WAITING_GRACE_MS = 400;

/**
 * Fleet: the host has not said yet which sessions this workspace has. Once its
 * Mac is gone nothing is on its way, and the pill below says so.
 */
export function WorkspaceWaitingState() {
	const { t } = useLingui();
	const { workspace } = useWorkspace();
	const { hosts } = useKnownHosts();
	const isMacGone = useMacGone(workspace.hostId);
	const isVisible = useDelayElapsed(true, WAITING_GRACE_MS);
	const name = hosts.find(
		(host) =>
			host.organizationId === workspace.organizationId &&
			host.machineId === workspace.hostId,
	)?.name;

	// In the upper half, right above the connection pill in the middle.
	return (
		<div className="h-full w-full">
			<output className="flex h-1/2 flex-col items-center justify-end gap-3 px-6 pb-14 text-center">
				{isVisible && (
					<>
						<span className="w-full max-w-xl truncate font-medium text-foreground text-xl">
							{editableName(getWorkspaceDisplayName(workspace))}
						</span>
						{!isMacGone && (
							<span className="flex items-center gap-2.5 text-muted-foreground text-sm">
								<WaveSpinner />
								{name
									? t({ message: `Waiting for ${name}…` })
									: t({ message: "Loading…" })}
							</span>
						)}
					</>
				)}
			</output>
		</div>
	);
}
