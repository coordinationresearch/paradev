import { useMoveChoices } from "../../hooks/useMoveChoices";
import { FleetChoiceFrame } from "../FleetChoiceFrame";
import { FleetMoveIcon } from "../FleetMoveIcon";

/** ⌘K's "Move session to": the same Macs and agents as the row's menu. */
export function FleetMoveFrame({
	workspaceId,
	name,
}: {
	workspaceId: string;
	name: string;
}) {
	const choices = useMoveChoices(workspaceId);
	const places: { key: string; name: string; image?: string | null }[] = [
		...(choices?.macs ?? []),
		...(choices?.agents ?? []),
	];
	return (
		<FleetChoiceFrame
			heading={`Move ${name} to`}
			empty="This session can't move anywhere."
			choices={places.map((place) => ({
				key: place.key,
				name: place.name,
				icon: <FleetMoveIcon image={place.image} />,
				onSelect: () => choices?.moveTo(place),
			}))}
		/>
	);
}
