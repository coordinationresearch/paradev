import {
	CommandEmpty,
	CommandGroup,
	CommandItem,
	CommandList,
} from "@superset/ui/command";
import type { ReactNode } from "react";
import { useFrameStackStore } from "renderer/commandPalette/core/frames";
import { scoreText } from "renderer/commandPalette/core/rankCommands";
import { useCommandPaletteQuery } from "renderer/commandPalette/ui/CommandPalette/CommandPalette";
import { MatchedText } from "renderer/commandPalette/ui/MatchedText";

export interface FleetChoice {
	key: string;
	name: string;
	icon?: ReactNode;
	onSelect: () => void;
}

/** A list of ⌘K's to pick one of, once a command there needs to know where. */
export function FleetChoiceFrame({
	heading,
	empty,
	choices,
}: {
	heading: string;
	/** Said when there is nothing to pick, whatever is typed. */
	empty: string;
	choices: readonly FleetChoice[];
}) {
	const query = useCommandPaletteQuery();
	const setOpen = useFrameStackStore((state) => state.setOpen);
	const shown = choices
		.map((choice) => ({
			choice,
			score: scoreText({ title: choice.name }, query),
		}))
		.filter(({ score }) => score > 0)
		.sort((a, b) => b.score - a.score);

	return (
		<CommandList>
			<CommandEmpty>{choices.length > 0 ? "No results" : empty}</CommandEmpty>
			{shown.length > 0 && (
				<CommandGroup heading={heading}>
					{shown.map(({ choice }) => (
						<CommandItem
							key={choice.key}
							value={choice.key}
							onSelect={() => {
								setOpen(false);
								choice.onSelect();
							}}
							className="gap-2.5 text-[13px]"
						>
							{choice.icon && (
								<span className="flex size-4 shrink-0 items-center justify-center text-muted-foreground">
									{choice.icon}
								</span>
							)}
							<span className="min-w-0 flex-1 truncate">
								<MatchedText text={choice.name} query={query} />
							</span>
						</CommandItem>
					))}
				</CommandGroup>
			)}
		</CommandList>
	);
}
