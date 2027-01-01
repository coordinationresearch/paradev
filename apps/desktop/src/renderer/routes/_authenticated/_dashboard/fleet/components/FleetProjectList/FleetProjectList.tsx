import { Trans } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { WandSparklesIcon } from "lucide-react";
import { ProjectThumbnail } from "renderer/routes/_authenticated/components/ProjectThumbnail";
import { useHeight } from "../../hooks/useHeight";
import type { SuggestedProject } from "../../utils/launchRules";
import { FleetKeys } from "../FleetKeys";

export interface ListedProject extends SuggestedProject {
	iconUrl?: string | null;
}

/**
 * The launcher's five projects under the prompt, with the one the session goes
 * to filled in. It unrolls as the user starts typing. Rows are plain buttons: a
 * listbox here would read as an open @ menu to Escape and Tab.
 */
export function FleetProjectList({
	projects,
	selectedId,
	viewedId,
	suggestedId,
	onSelectProject,
}: {
	projects: readonly ListedProject[];
	selectedId: string | null;
	/** The project open behind the overlay. */
	viewedId: string | null;
	suggestedId: string | null;
	onSelectProject: (projectId: string) => void;
}) {
	const [list, height] = useHeight();
	return (
		<div
			data-fleet-project-list
			className="overflow-hidden transition-[height] duration-[260ms] ease-out motion-reduce:transition-none"
			style={{ height }}
		>
			{projects.length > 0 && (
				<ul
					ref={list}
					className="flex flex-col gap-0.5 border-foreground/10 border-t p-2.5"
				>
					{projects.map(({ id, name, iconUrl }, row) => (
						<li key={id}>
							<button
								type="button"
								data-fleet-listed-project={id}
								aria-pressed={id === selectedId}
								// Keeps the caret in the prompt.
								onMouseDown={(event) => event.preventDefault()}
								onClick={() => onSelectProject(id)}
								className={cn(
									"flex h-[30px] w-full min-w-0 items-center gap-2.5 rounded-lg px-2.5 text-left text-foreground text-sm",
									id === selectedId
										? "bg-foreground/10"
										: "hover:bg-foreground/5",
								)}
							>
								<ProjectThumbnail
									projectName={name}
									iconUrl={iconUrl}
									className="size-[18px]"
								/>
								<span className="truncate">{name}</span>
								{id === viewedId && (
									<span className="shrink-0 text-muted-foreground text-xs">
										<Trans>open now</Trans>
									</span>
								)}
								{id === suggestedId && (
									<span className="flex shrink-0 items-center gap-1 text-muted-foreground text-xs">
										<WandSparklesIcon className="size-3" />
										<Trans>suggested</Trans>
										<FleetKeys keys="⇥" />
									</span>
								)}
								<FleetKeys keys={`⌘${row + 1}`} className="ml-auto" />
							</button>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}
