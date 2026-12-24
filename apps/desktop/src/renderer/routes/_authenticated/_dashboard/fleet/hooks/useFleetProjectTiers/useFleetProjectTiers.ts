import { toast } from "@superset/ui/sonner";
import { useCallback } from "react";
import { useCollections } from "renderer/routes/_authenticated/providers/CollectionsProvider";
import { FLEET_HIDDEN, moveProjectToTier } from "../../utils/projectTiers";

/** Moves projects between Projects, Inactive and Hidden. */
export function useFleetProjectTiers() {
	const collections = useCollections();
	const moveToTier = useCallback(
		(projectId: string, groupId: string | null) =>
			moveProjectToTier(collections, projectId, groupId),
		[collections],
	);
	/** Returns a hidden project to the section it was hidden from. */
	const showProject = useCallback(
		(projectId: string, name: string) => {
			const groupId = collections.sidebarProjects.get(projectId)?.groupId;
			moveToTier(projectId, groupId ?? null);
			toast(`Showing "${name}" again`, {
				action: {
					label: "Undo",
					onClick: () => moveToTier(projectId, FLEET_HIDDEN),
				},
			});
		},
		[collections, moveToTier],
	);
	return { moveToTier, showProject };
}
