import { Trans } from "@lingui/react/macro";
import { WaveSpinner } from "@superset/ui/atoms/WaveSpinner";

interface WorkspaceRestoringStateProps {
	/** The session's name. */
	name: string;
	agent: { label: string };
}

/** Fleet: in place of a session whose agent died, while it comes back. */
export function WorkspaceRestoringState({
	name,
	agent,
}: WorkspaceRestoringStateProps) {
	return (
		<output className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
			<span className="w-full max-w-xl truncate font-medium text-foreground text-xl">
				{name}
			</span>
			<span className="flex items-center gap-2.5 text-muted-foreground text-sm">
				<WaveSpinner />
				<Trans>Resuming {agent.label}…</Trans>
			</span>
		</output>
	);
}
