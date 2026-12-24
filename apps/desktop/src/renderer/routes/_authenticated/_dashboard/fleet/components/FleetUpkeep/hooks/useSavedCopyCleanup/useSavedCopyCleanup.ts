import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { electronTrpcClient } from "renderer/lib/trpc-client";
import { copiesToDrop } from "./copiesToDrop";

/** Deletes the saved copies of workspaces that are archived or gone, on any Mac. */
export function useSavedCopyCleanup() {
	const queryClient = useQueryClient();
	useEffect(
		() =>
			queryClient.getQueryCache().subscribe((event) => {
				const drop = copiesToDrop(event);
				if (!drop) return;
				const { hostId, archived, present } = drop;
				const copies = electronTrpcClient.savedCopies;
				if (present) {
					copies.keepOnly
						.mutate({ hostId, workspaceIds: present, archivedIds: archived })
						.catch(() => {});
					return;
				}
				for (const workspaceId of archived) {
					copies.removeWorkspace
						.mutate({ hostId, workspaceId })
						.catch(() => {});
				}
			}),
		[queryClient],
	);
}
