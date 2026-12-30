import { Trans, useLingui } from "@lingui/react/macro";
import { FEATURE_FLAGS } from "@superset/shared/constants";
import { CommandEmpty, CommandGroup, CommandList } from "@superset/ui/command";
import { useFeatureFlagEnabled } from "posthog-js/react";
import { type ReactNode, useMemo } from "react";
import {
	FleetMessageNote,
	READING_MESSAGES,
} from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetMessageNote";
import type { FleetMessageHits } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useFleetMessageHits";
import { useGridSwapStore } from "renderer/routes/_authenticated/_dashboard/fleet/utils/gridSwap";
import type { AccessibleV2Workspace } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import { useCommandContext } from "../../core/ContextProvider";
import { rankSections, scoreCommand } from "../../core/rankCommands";
import type { Command } from "../../core/types";
import { useActiveCommands } from "../../core/useActiveCommands";
import { WORKSPACES_COMMAND_ID } from "../../modules/navigation/commands";
import { ChatSearchResults } from "../ChatSearchResults";
import { CommandItemRow } from "../CommandItemRow/CommandItemRow";
import {
	type PickedRow,
	useFirstRowStaysPicked,
} from "../hooks/useFirstRowStaysPicked";
import { useSwitcherGroups } from "../WorkspaceList/hooks/useSwitcherGroups";
import { addMessageHits } from "../WorkspaceList/utils/addMessageHits";
import {
	rankSwitcherRows,
	type SwitcherRow,
	switcherRowScore,
} from "../WorkspaceList/utils/bucketWorkspaces";
import { RootWorkspacesSection } from "./components/RootWorkspacesSection";
import { parseRootQuery } from "./utils/parseRootQuery";

const TOP_WORKSPACES = 3;
const MATCHED_WORKSPACES = 5;

interface CommandListViewProps {
	query: string;
	onSelect: (command: Command) => void;
	picked: PickedRow;
}

interface Block {
	key: string;
	first: string | undefined;
	best: number;
	node: ReactNode;
}

interface RootWorkspaceRows {
	workspaceRows: SwitcherRow<AccessibleV2Workspace>[];
	/** What the workspace rows were ranked and marked by. */
	text: string;
	/** The query started with "#": it is about workspaces, not commands. */
	workspacesOnly: boolean;
	/** Fleet: what was said in the workspaces, and which Macs couldn't be read. */
	messages: FleetMessageHits;
}

function useRootWorkspaceRows(
	enabled: boolean,
	query: string,
): RootWorkspaceRows {
	const { groups, query: parsed, messages } = useSwitcherGroups(query, enabled);
	const isSwapping = useGridSwapStore((state) => state.isOn);
	const onTiles = useGridSwapStore((state) => state.shown);
	return useMemo(() => {
		const text = parsed.text;
		const workspacesOnly = parsed.scope === "all";
		if (!enabled) return { workspaceRows: [], text, workspacesOnly, messages };
		if (text) {
			return {
				workspaceRows: addMessageHits(
					rankSwitcherRows(groups, text),
					groups,
					text,
					messages.byWorkspace,
				).slice(0, MATCHED_WORKSPACES),
				text,
				workspacesOnly,
				messages,
			};
		}
		const workspaceRows = groups
			.flatMap((group) => group.rows)
			.filter(
				(row) =>
					!row.isCurrent && !(isSwapping && onTiles.has(row.workspace.id)),
			)
			.slice(
				0,
				workspacesOnly || isSwapping ? MATCHED_WORKSPACES : TOP_WORKSPACES,
			);
		return { workspaceRows, text, workspacesOnly, messages };
	}, [enabled, parsed, groups, messages, isSwapping, onTiles]);
}

export function CommandListView({
	query,
	onSelect,
	picked,
}: CommandListViewProps) {
	const { i18n } = useLingui();
	const context = useCommandContext();
	const sections = useActiveCommands(context);
	const chatSearchEnabled =
		useFeatureFlagEnabled(FEATURE_FLAGS.WORKSPACE_MOVES) === true;
	const parsed = parseRootQuery(query);
	const trimmed = parsed.query.trim();
	const ranked = useMemo(
		() => rankSections(sections, parsed.query),
		[sections, parsed.query],
	);
	const { workspaceRows, text, workspacesOnly, messages } =
		useRootWorkspaceRows(!parsed.commandsOnly, trimmed);
	const showsWorkspaces = !parsed.commandsOnly;
	const showsWorkspaceSection =
		showsWorkspaces && (workspaceRows.length > 0 || !text);
	const showsCommands = !(showsWorkspaces && workspacesOnly);

	// With a query, workspaces and command sections rank against each other
	// on the same score; without one, workspaces lead.
	const blocks: Block[] = [];
	if (showsWorkspaceSection) {
		blocks.push({
			key: "workspaces",
			first: workspaceRows[0]?.workspace.id,
			best: text
				? Math.max(
						0,
						...workspaceRows.map((row) => switcherRowScore(row, text)),
					)
				: 1,
			node: (
				<RootWorkspacesSection
					key="workspaces"
					rows={workspaceRows}
					query={text}
				/>
			),
		});
	}
	if (showsCommands) {
		for (const section of ranked) {
			// The section's "All workspaces" row stands in for the Workspaces command.
			const commands = showsWorkspaceSection
				? section.commands.filter(
						(command) => command.id !== WORKSPACES_COMMAND_ID,
					)
				: section.commands;
			const first = commands[0];
			if (!first) continue;
			blocks.push({
				key: section.id,
				first: first.id,
				best: trimmed ? scoreCommand(first, trimmed) : 0.5,
				node: (
					<CommandGroup key={section.id} heading={i18n._(section.label)}>
						{commands.map((command) => (
							<CommandItemRow
								key={command.id}
								command={command}
								onSelect={onSelect}
								query={trimmed}
							/>
						))}
					</CommandGroup>
				),
			});
		}
	}
	blocks.sort((a, b) => b.best - a.best);
	useFirstRowStaysPicked(picked, blocks[0]?.first, trimmed);

	return (
		<CommandList>
			<CommandEmpty>
				{messages.reading ? READING_MESSAGES : <Trans>No results</Trans>}
			</CommandEmpty>
			{blocks.map((block) => block.node)}
			{chatSearchEnabled && showsCommands && !parsed.commandsOnly && (
				<ChatSearchResults query={parsed.query} />
			)}
			<FleetMessageNote messages={messages} />
		</CommandList>
	);
}
