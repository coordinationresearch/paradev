import type { SuggestedProject } from "../../utils/launchRules";
import { FleetKeys } from "../FleetKeys";

/** The project the prompt seems to be about, with the key that switches to it. Its row says so instead when the projects are listed. */
export function FleetProjectChip({
	project,
	onSelectProject,
}: {
	project: SuggestedProject;
	onSelectProject: (projectId: string) => void;
}) {
	return (
		<button
			type="button"
			data-fleet-launch-project={project.id}
			// Keeps the caret in the prompt.
			onMouseDown={(event) => event.preventDefault()}
			onClick={() => onSelectProject(project.id)}
			className="flex h-6 min-w-0 items-center gap-1.5 rounded-md bg-muted px-2 text-foreground text-xs hover:bg-accent"
		>
			<FleetKeys keys="⇥" />
			<span className="truncate">Switch to {project.name}</span>
		</button>
	);
}
