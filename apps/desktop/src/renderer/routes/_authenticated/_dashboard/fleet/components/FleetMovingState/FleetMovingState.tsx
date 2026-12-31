import { WaveSpinner } from "@superset/ui/atoms/WaveSpinner";

interface FleetMovingStateProps {
	/** The session's name. */
	name: string;
	/** A Mac, an agent or a project. */
	to: string;
}

/** In place of a session whose agent has closed to go somewhere else. */
export function FleetMovingState({ name, to }: FleetMovingStateProps) {
	return (
		<output className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
			<span className="w-full max-w-xl truncate font-medium text-foreground text-xl">
				{name}
			</span>
			<span className="flex items-center gap-2.5 text-muted-foreground text-sm">
				<WaveSpinner />
				{`Moving to ${to}…`}
			</span>
		</output>
	);
}
