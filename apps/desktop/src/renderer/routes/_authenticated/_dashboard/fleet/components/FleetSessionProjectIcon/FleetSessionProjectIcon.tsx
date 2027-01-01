import { cn } from "@superset/ui/utils";
import { type ReactNode, useContext } from "react";
import { resolveProjectIconUrl } from "renderer/hooks/host-projects/resolveProjectIconUrl";
import { HostProjectsContext } from "renderer/hooks/host-projects/useHostProjects";
import { ProjectThumbnail } from "renderer/routes/_authenticated/components/ProjectThumbnail";
import { useHostWorkspacesSelector } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";

/** Which project a mentioned session is in, as its sidebar row shows it. */
export function FleetSessionProjectIcon({
	workspaceId,
	className,
	fallback = null,
}: {
	workspaceId: string;
	className?: string;
	/** For a session that is gone or has no project. */
	fallback?: ReactNode;
}) {
	const projectId = useHostWorkspacesSelector(
		({ findWorkspace }) => findWorkspace(workspaceId)?.projectId ?? null,
	);
	const project = useContext(HostProjectsContext)?.projects.find(
		({ projectKey }) => projectKey === projectId,
	);
	if (!project) return fallback;
	return (
		<span
			// Clipped, it sits on a line of text by its edge and not by its letter.
			className={cn("overflow-hidden", className)}
			title={project.name}
			data-session-project=""
		>
			<ProjectThumbnail
				projectName={project.name}
				iconUrl={resolveProjectIconUrl(project)}
				color={project.color}
				className="size-full rounded-[3px] text-[8px] leading-none"
			/>
		</span>
	);
}
