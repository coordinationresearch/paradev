import { Kbd } from "@superset/ui/kbd";
import type { FleetLaunchMac } from "main/lib/fleet-launch";
import type { SuggestedProject } from "../../utils/launchRules";

const WHY: Record<string, string> = {
	"over-cap": "is over its load cap",
	busy: "is busy",
	sick: "is failing its health check",
	"no-project": "doesn't have this project",
	"no-sessions": "doesn't take new sessions",
};

/**
 * The project the prompt seems to be about, with the key that switches to it,
 * then the Mac the session starts on when it isn't the one it was opened from,
 * and why. A reason this build doesn't know leaves the Mac's name alone.
 */
export function FleetLaunchChips({
	mac,
	project,
	onSelectProject,
}: {
	mac: FleetLaunchMac | null;
	project: SuggestedProject | null;
	onSelectProject: (projectId: string) => void;
}) {
	const why = mac && WHY[mac.why];
	return (
		<>
			{project && (
				<button
					type="button"
					data-fleet-launch-project={project.id}
					// Keeps the caret in the prompt.
					onMouseDown={(event) => event.preventDefault()}
					onClick={() => onSelectProject(project.id)}
					className="flex h-6 min-w-0 items-center gap-1.5 rounded-md bg-muted pr-2 pl-1 text-foreground text-xs hover:bg-accent"
				>
					<Kbd className="h-4 bg-background">⇥</Kbd>
					<span className="truncate">Switch to {project.name}</span>
				</button>
			)}
			{mac && (
				<span
					data-fleet-launch-mac={mac.label}
					className="flex h-6 min-w-0 items-center rounded-md bg-muted px-2 text-muted-foreground text-xs"
				>
					<span className="truncate">
						{why ? `${mac.label}: ${mac.fromLabel} ${why}` : mac.label}
					</span>
				</span>
			)}
		</>
	);
}
