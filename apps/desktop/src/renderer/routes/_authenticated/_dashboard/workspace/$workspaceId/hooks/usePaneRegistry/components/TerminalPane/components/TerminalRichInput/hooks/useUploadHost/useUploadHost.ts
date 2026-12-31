import type { PromptInputFile } from "@superset/ui/ai-elements/prompt-input";
import { workspaceTrpc } from "@superset/workspace-client";
import { useMemo } from "react";
import { useAttachmentRoute } from "../../../../../../hooks/useAttachmentRoute";
import { useSendAttachments } from "../../../../../../hooks/useSendAttachments";
import type { UploadHost } from "../../utils/earlyUploads";

/** The composer holds a file as a blob URL, or a data URL once it was sent. */
async function toFile(part: PromptInputFile): Promise<File> {
	const blob = await (await fetch(part.url)).blob();
	return new File([blob], part.filename ?? "", {
		type: part.mediaType || blob.type,
	});
}

/** Fleet: the workspace a message box's files go to, and whether it can take them yet. */
export function useUploadHost(workspaceId: string): {
	host: UploadHost;
	isReady: boolean;
} {
	const { route, worktreePath } = useAttachmentRoute(workspaceId);
	const sendAttachments = useSendAttachments(workspaceId);
	const { client } = workspaceTrpc.useUtils();

	const host = useMemo<UploadHost>(() => {
		const at = (path: string) => ({
			workspaceId,
			absolutePath: `${worktreePath}/${path}`,
		});
		return {
			upload: async (part) => {
				const [path] = await sendAttachments([await toFile(part)]);
				if (!path) throw new Error("The upload gave no path");
				return path;
			},
			revisionOf: async (path) =>
				(await client.filesystem.getMetadata.query(at(path)))?.revision ?? null,
			remove: (path, revision) =>
				client.filesystem.removeFileIfUnchanged.mutate({
					...at(path),
					revision,
				}),
		};
	}, [workspaceId, worktreePath, sendAttachments, client]);

	return { host, isReady: route !== null && worktreePath !== undefined };
}
