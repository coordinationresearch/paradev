import { useLingui } from "@lingui/react/macro";
import type { PromptInputCommand } from "@superset/chat-ui/PromptInput";
import { useMemo, useRef } from "react";
import { FleetMarkIcon } from "../../components/FleetMarkIcon";
import type { Priority } from "../../utils/queue";

/** Fleet: "/urgent" and "/important" in the new-session prompt, which mark the session it starts. */
export function useFleetPriorityCommands(
	onPick: (priority: Priority) => void,
): PromptInputCommand[] {
	const { t } = useLingui();
	const pick = useRef(onPick);
	pick.current = onPick;

	return useMemo(() => {
		const command = (
			priority: Priority,
			title: string,
		): PromptInputCommand => ({
			id: `fleet-priority:${priority}`,
			title,
			icon: <FleetMarkIcon priority={priority} className="size-4" />,
			group: t({ message: "Priority" }),
			inline: true,
			typed: "priority",
			onSelect: () => pick.current(priority),
		});
		return [
			command("urgent", t({ message: "Urgent" })),
			command("high", t({ message: "Important" })),
		];
	}, [t]);
}
