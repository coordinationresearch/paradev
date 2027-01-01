import { AttachmentFileCard } from "@superset/chat-ui/AttachmentFileCard";
import { useState } from "react";
import type { AttachmentPart } from "../../../../../../../../../../utils/sendAttachmentsToWorkspace";
import {
	type HostAttachmentRead,
	useAttachmentSource,
} from "../../../../../../hooks/useAttachmentSource";

export function AttachmentThumbnail({
	hostRead,
	part,
}: {
	hostRead: HostAttachmentRead | null;
	part: AttachmentPart;
}) {
	const { src, isLoading } = useAttachmentSource(part, hostRead);
	const [unrenderable, setUnrenderable] = useState(false);
	if (isLoading)
		return (
			<div className="size-40 animate-pulse rounded-chat bg-foreground/10" />
		);
	if (!src || unrenderable)
		return (
			<AttachmentFileCard
				className="w-auto min-w-40 max-w-72"
				mediaType={part.mimeType}
				name={part.name}
			/>
		);
	return (
		<div className="size-40 overflow-hidden rounded-chat">
			<img
				alt={part.name}
				className="-outline-offset-1 size-full rounded-chat object-cover outline outline-foreground/15"
				draggable={false}
				onError={() => setUnrenderable(true)}
				src={src}
			/>
		</div>
	);
}
