import { ProjectThumbnail } from "renderer/routes/_authenticated/components/ProjectThumbnail";
import { useMoveChoices } from "../../hooks/useMoveChoices";
import { type FleetChoice, FleetChoiceFrame } from "../FleetChoiceFrame";
import { FleetMoveIcon } from "../FleetMoveIcon";

/** ⌘K's "Move session to": the same Macs, agents and projects as the row's menu. */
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
	const projects = choices
		? [...choices.projects, ...choices.hiddenProjects]
		: [];
	return (
		<FleetChoiceFrame
			heading={`Move ${name} to`}
			empty="This session can't move anywhere."
			choices={[
				...places.map(
					(place): FleetChoice => ({
						key: place.key,
						name: place.name,
						icon: <FleetMoveIcon image={place.image} />,
						onSelect: () => choices?.moveTo(place),
					}),
				),
				...projects.map(
					(project): FleetChoice => ({
						key: project.key,
						name: project.name,
						icon: (
							<ProjectThumbnail
								className="size-4 text-[10px]"
								projectName={project.name}
								iconUrl={project.iconUrl}
								color={project.color}
							/>
						),
						onSelect: () => choices?.moveTo(project),
					}),
				),
			]}
		/>
	);
}
