import type { MessageDescriptor } from "@lingui/core";
import { BrushCleaning } from "lucide-react";
import {
	LuArrowRightLeft,
	LuEllipsis,
	LuMerge,
	LuMonitor,
} from "react-icons/lu";
import type {
	Command,
	CommandProvider,
} from "renderer/commandPalette/core/types";
import { FleetMergeFrame } from "../../components/FleetMergeFrame";
import { FleetMoveFrame } from "../../components/FleetMoveFrame";
import { useFleetSettings } from "../fleetSettings";
import { readName } from "../queue";

/** The fork's words are only in English, so its catalogs don't have them. */
const said = (message: string): MessageDescriptor => ({ id: message, message });

/** The fork's own commands in ⌘K. */
export const fleetProvider: CommandProvider = {
	id: "fleet",
	provide: ({ workspace }) => {
		const commands: Command[] = [
			{
				id: "fleet.toggleRowMacs",
				title: said("Toggle each session's Mac"),
				section: "actions",
				icon: LuMonitor,
				keywords: ["fleet", "show", "local", "remote", "icon", "wifi"],
				run: () => {
					const { showsMacs, setShowsMacs } = useFleetSettings.getState();
					setShowsMacs(!showsMacs);
				},
			},
			{
				id: "fleet.toggleClean",
				title: said("Toggle clean mode"),
				section: "actions",
				icon: BrushCleaning,
				keywords: ["fleet", "sidebar", "waiting", "hide", "focus"],
				hotkeyId: "FLEET_CLEAN",
				run: () => useFleetSettings.getState().toggleClean(),
			},
			...(useFleetSettings.getState().isClean
				? [
						{
							id: "fleet.toggleCleanRest",
							title: said("Show everything in every project"),
							section: "actions" as const,
							icon: LuEllipsis,
							keywords: [
								"fleet",
								"sidebar",
								"other",
								"hidden",
								"running",
								"clean",
							],
							hotkeyId: "FLEET_CLEAN_REST" as const,
							run: () => useFleetSettings.getState().toggleCleanWhole(),
						},
					]
				: []),
		];
		// A project's own checkout is no session, so it neither moves nor merges.
		if (workspace?.workspaceType !== "worktree") return commands;
		const { id } = workspace;
		const name = readName(workspace.name).title;
		commands.push(
			{
				id: `fleet.move:${id}`,
				title: said("Move session to"),
				section: "workspace",
				icon: LuArrowRightLeft,
				keywords: [
					"fleet",
					"mac",
					"computer",
					"project",
					"hand",
					"claude",
					"codex",
				],
				renderFrame: () => <FleetMoveFrame workspaceId={id} name={name} />,
				framePlaceholder: said("Move this session to…"),
			},
			{
				id: `fleet.merge:${id}`,
				title: said("Merge session into"),
				section: "workspace",
				icon: LuMerge,
				keywords: ["fleet", "combine", "fold", "join"],
				renderFrame: () => <FleetMergeFrame workspaceId={id} name={name} />,
				framePlaceholder: said("Merge this session into…"),
			},
		);
		return commands;
	},
};
