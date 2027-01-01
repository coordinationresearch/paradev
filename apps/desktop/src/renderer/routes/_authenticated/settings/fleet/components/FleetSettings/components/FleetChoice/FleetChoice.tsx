import { Label } from "@superset/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@superset/ui/toggle-group";
import { HighlightText } from "renderer/routes/_authenticated/settings/components/HighlightText";
import { useSettingsSearchQuery } from "renderer/stores/settings-state";

/** A setting with a few choices, side by side. */
export function FleetChoice<Choice extends string>({
	id,
	title,
	description,
	choices,
	names,
	value,
	onPick,
}: {
	id: string;
	title: string;
	description: string;
	choices: readonly Choice[];
	names: Readonly<Record<Choice, string>>;
	value: Choice;
	onPick: (choice: Choice) => void;
}) {
	const searchQuery = useSettingsSearchQuery();
	return (
		<div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
			<div className="min-w-0 flex-1 basis-64 space-y-0.5">
				<Label id={id} className="text-sm font-medium">
					<HighlightText text={title} query={searchQuery} />
				</Label>
				<p className="text-xs text-muted-foreground">
					<HighlightText text={description} query={searchQuery} />
				</p>
			</div>
			<ToggleGroup
				type="single"
				variant="outline"
				size="sm"
				aria-labelledby={id}
				value={value}
				// A press on the chosen one gives "".
				onValueChange={(picked) => {
					if (picked) onPick(picked as Choice);
				}}
			>
				{choices.map((each) => (
					<ToggleGroupItem
						key={each}
						value={each}
						className="px-3 data-[state=on]:bg-foreground/20"
					>
						{names[each]}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
		</div>
	);
}
