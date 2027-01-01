import { Trans, useLingui } from "@lingui/react/macro";
import { FEATURE_FLAGS } from "@superset/shared/constants";
import { CommandEmpty, CommandGroup, CommandList } from "@superset/ui/command";
import { useFeatureFlagEnabled } from "posthog-js/react";
import { useMemo } from "react";
import {
	FleetMessageNote,
	READING_MESSAGES,
} from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetMessageNote";
import { FleetSearchResults } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetSearchResults";
import { useFleetSearch } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useFleetSearch";
import { useCommandContext } from "../../core/ContextProvider";
import { rankSections, scoreCommand } from "../../core/rankCommands";
import type { Command } from "../../core/types";
import { useActiveCommands } from "../../core/useActiveCommands";
import { ChatSearchResults } from "../ChatSearchResults";
import { CommandItemRow } from "../CommandItemRow/CommandItemRow";
import {
	type PickedRow,
	useFirstRowStaysPicked,
} from "../hooks/useFirstRowStaysPicked";
import { parseRootQuery } from "./utils/parseRootQuery";

interface CommandListViewProps {
	query: string;
	onSelect: (command: Command) => void;
	picked: PickedRow;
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
	// Fleet: sessions lead, and commands come once their name is typed.
	const search = useFleetSearch(trimmed, !parsed.commandsOnly);
	const showsCommands =
		parsed.commandsOnly ||
		(!search.sessionsOnly && (trimmed !== "" || search.isEmpty));
	const firstCommand = showsCommands ? ranked[0]?.commands[0] : undefined;
	const commandsLead =
		firstCommand !== undefined &&
		scoreCommand(firstCommand, trimmed) > search.best;
	const commands = showsCommands
		? ranked.map((section) => (
				<CommandGroup key={section.id} heading={i18n._(section.label)}>
					{section.commands.map((command) => (
						<CommandItemRow
							key={command.id}
							command={command}
							onSelect={onSelect}
							query={trimmed}
						/>
					))}
				</CommandGroup>
			))
		: null;
	const first = commandsLead
		? firstCommand.id
		: (search.firstNamed ?? firstCommand?.id ?? search.first);
	useFirstRowStaysPicked(picked, first, trimmed);

	return (
		<CommandList>
			<CommandEmpty>
				{search.messages.reading ? READING_MESSAGES : <Trans>No results</Trans>}
			</CommandEmpty>
			{commandsLead && commands}
			<FleetSearchResults search={search} part="named" />
			{!commandsLead && commands}
			{!parsed.commandsOnly && (
				<FleetSearchResults search={search} part="rest" />
			)}
			{chatSearchEnabled && showsCommands && !parsed.commandsOnly && (
				<ChatSearchResults query={parsed.query} />
			)}
			<FleetMessageNote messages={search.messages} />
		</CommandList>
	);
}
