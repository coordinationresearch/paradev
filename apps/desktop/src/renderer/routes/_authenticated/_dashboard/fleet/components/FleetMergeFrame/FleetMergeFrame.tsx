import { useMergeChoices } from "../../hooks/useMergeChoices";
import { FleetChoiceFrame } from "../FleetChoiceFrame";

/** ⌘K's "Merge session into": the same sessions as the row's menu. */
export function FleetMergeFrame({
	workspaceId,
	name,
}: {
	workspaceId: string;
	name: string;
}) {
	const { sessions, mergeInto } = useMergeChoices(workspaceId);
	return (
		<FleetChoiceFrame
			heading={`Merge ${name} into`}
			empty="This project has no other session on this Mac to merge into."
			choices={sessions.map((session) => ({
				key: session.id,
				name: session.name,
				onSelect: () => mergeInto(session),
			}))}
		/>
	);
}
