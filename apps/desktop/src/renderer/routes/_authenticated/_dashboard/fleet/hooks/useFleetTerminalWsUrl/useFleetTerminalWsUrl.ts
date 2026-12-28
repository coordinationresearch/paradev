import { SUPERSET_CLIENT_MACHINE_QUERY_PARAM } from "@superset/shared/host-routing";
import { useWorkspaceWsUrl } from "@superset/workspace-client";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";

/** A terminal's WebSocket URL that names this Mac, so the host can refuse or log the call by machine. */
export function useFleetTerminalWsUrl(terminalId: string): string {
	const { machineId } = useLocalHostService();
	return useWorkspaceWsUrl(
		`/terminal/${terminalId}`,
		machineId
			? { [SUPERSET_CLIENT_MACHINE_QUERY_PARAM]: machineId }
			: undefined,
	);
}
