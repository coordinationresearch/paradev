import { MAX_THUMBNAIL_BYTES } from "@superset/shared/attachment-limits";
import type { QueryClient } from "@tanstack/react-query";
import type { FileUIPart } from "ai";
import { chatImageKey } from "../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/hooks/useChatImageSource";
import {
	attachmentSourceKey,
	isThumbnailable,
} from "../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/utils/attachmentSource";
import { parseAttachmentTags } from "../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/utils/attachmentTags";
import type { AttachmentPart } from "../../../workspace/$workspaceId/hooks/usePaneRegistry/utils/sendAttachmentsToWorkspace";
import { imageType, withAttachmentTags } from "../shownChat";

export type SentFiles = ReturnType<typeof sentFiles>;

/**
 * The files with a message on its way. The chat draws them from the message
 * box's own copy, before and after they reach the workspace.
 */
export function sentFiles(
	queryClient: QueryClient,
	id: string,
	files: readonly FileUIPart[],
) {
	const parts = files.map(({ filename, url }, index): AttachmentPart => {
		const name = filename ?? `attachment_${index + 1}`;
		return {
			type: "attachment",
			attachmentId: `${id}/${index}`,
			name,
			mimeType: imageType(name),
			sizeBytes: Math.floor((url.length - url.indexOf(",") - 1) * 0.75),
		};
	});
	for (const [index, part] of parts.entries())
		queryClient.setQueryData(attachmentSourceKey(part), files[index]?.url);
	const pictures = Promise.all(
		files.map(async ({ url }, index) =>
			parts[index] && isThumbnailable(parts[index])
				? (await fetch(url)).blob()
				: null,
		),
	).catch(() => []);

	return {
		parts,
		/** They are in the workspace, at the paths in `full`, where the chat reads them from now on. */
		arrive: async (
			full: string,
			workspace: { workspaceId: string; worktreePath: string },
		) => {
			const { attachments } = parseAttachmentTags(withAttachmentTags(full));
			const written = attachments.slice(-files.length);
			if (written.length !== files.length) return;
			for (const [index, blob] of (await pictures).entries()) {
				const file = written[index];
				if (!file || !blob) continue;
				const key = chatImageKey(
					{
						workspaceId: workspace.workspaceId,
						absolutePath: `${workspace.worktreePath}/${file.path}`,
						maxBytes: MAX_THUMBNAIL_BYTES,
					},
					file.type,
				);
				queryClient.setQueryData(key, blob.slice(0, blob.size, file.type));
			}
		},
		forget: () => {
			for (const part of parts)
				queryClient.removeQueries({
					queryKey: attachmentSourceKey(part),
					exact: true,
				});
		},
	};
}
