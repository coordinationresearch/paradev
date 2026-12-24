import { useLingui } from "@lingui/react/macro";
import type { PromptInputCommand } from "@superset/chat-ui/PromptInput";
import { useMemo, useRef } from "react";
import { HiOutlineComputerDesktop, HiOutlineServer } from "react-icons/hi2";
import { computerNumber } from "renderer/routes/_authenticated/_dashboard/fleet/utils/computerNumber";
import { useWorkspaceHostOptions } from "renderer/routes/_authenticated/components/DashboardNewWorkspaceModal/components/DashboardNewWorkspaceForm/components/DevicePicker/hooks/useWorkspaceHostOptions";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";

/** Fleet: the "/" list of computers in the new-session prompt, which sets the host pill. */
export function useFleetComputerCommands(
	onPick: (hostId: string) => void,
): PromptInputCommand[] {
	const { t } = useLingui();
	const { machineId } = useLocalHostService();
	const { currentDeviceName, otherHosts } = useWorkspaceHostOptions();
	const pick = useRef(onPick);
	pick.current = onPick;

	return useMemo(() => {
		const computer = (
			id: string,
			title: string,
			icon: PromptInputCommand["icon"],
			hint?: string,
		): PromptInputCommand => ({
			id: `fleet-computer:${id}`,
			title,
			searchAliases: computerNumber(title),
			hint,
			icon,
			group: t({ message: "Computer" }),
			inline: true,
			typed: "computer",
			onSelect: () => pick.current(id),
		});
		return [
			...(machineId && currentDeviceName
				? [
						computer(
							machineId,
							currentDeviceName,
							<HiOutlineComputerDesktop className="size-4" />,
							t({ message: "This Mac" }),
						),
					]
				: []),
			...otherHosts.map((host) =>
				computer(
					host.id,
					host.name,
					<HiOutlineServer className="size-4" />,
					host.isOnline ? undefined : t({ message: "offline" }),
				),
			),
		];
	}, [t, machineId, currentDeviceName, otherHosts]);
}
