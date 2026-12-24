import { useHostProjects } from "renderer/hooks/host-projects/useHostProjects";

/** The project's name as the sidebar has it; null for a session with none. */
export function useFleetProjectName(projectId: string | null): string | null {
	const { projects } = useHostProjects();
	if (projectId === null) return null;
	return (
		projects.find((project) => project.projectKey === projectId)?.name ?? null
	);
}
