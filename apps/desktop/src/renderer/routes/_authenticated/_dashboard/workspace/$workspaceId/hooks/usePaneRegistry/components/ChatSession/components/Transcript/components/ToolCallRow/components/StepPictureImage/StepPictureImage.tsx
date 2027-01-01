import { Trans, useLingui } from "@lingui/react/macro";
import { useCallback, useState } from "react";
import { useChatImageSource } from "../../../../hooks/useChatImageSource";
import { useChatImageGallery } from "../../../../providers/ChatImageGalleryProvider";
import { galleryImageId } from "../../../../utils/galleryImages";
import {
	type StepPicture,
	stepPictureKey,
} from "../../../../utils/stepPictures";

/** As tall as a step's output gets (`DetailScroll`). */
const MAX_HEIGHT = 298;
const UNKNOWN_SIZE = { width: 1600, height: 1000 };

/** Fleet: a picture the agent looked at, whole, in the room it takes from the start. */
export function StepPictureImage({
	owner,
	picture,
}: {
	/** Its step's id. */
	owner: string;
	picture: StepPicture;
}) {
	const { t } = useLingui();
	const { open, registerThumbnail } = useChatImageGallery();
	const filename = picture.name;
	const path = stepPictureKey(picture);
	const id = galleryImageId(owner, path);
	const source = useChatImageSource(
		{ path, mimeType: picture.mimeType, step: picture },
		{ full: true },
	);
	const [drawnSize, setDrawnSize] = useState<typeof UNKNOWN_SIZE>();
	const [unrenderable, setUnrenderable] = useState(false);
	const register = useCallback(
		(element: HTMLElement | null) => {
			registerThumbnail(id, element);
			return () => registerThumbnail(id, null);
		},
		[id, registerThumbnail],
	);

	if (source.status === "error" || unrenderable)
		return (
			<span className="text-muted-foreground text-xs">
				<Trans>Could not load image</Trans>
			</span>
		);
	const { width, height } =
		drawnSize ??
		(picture.width && picture.height
			? { width: picture.width, height: picture.height }
			: UNKNOWN_SIZE);
	const room = {
		aspectRatio: `${width} / ${height}`,
		width: Math.min(width, (MAX_HEIGHT * width) / height),
	};
	if (source.status !== "ready")
		return (
			<div
				className="max-w-full animate-pulse rounded-md bg-foreground/10"
				style={room}
			/>
		);
	return (
		<button
			type="button"
			aria-label={t({ message: `Preview ${filename}` })}
			className="block max-w-full cursor-zoom-in overflow-hidden rounded-md focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
			onClick={() => open(id)}
			ref={register}
			style={room}
		>
			<img
				alt={filename}
				className="-outline-offset-1 size-full rounded-md object-contain outline outline-foreground/15"
				draggable={false}
				onError={() => setUnrenderable(true)}
				onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => {
					if (!picture.width && naturalWidth && naturalHeight)
						setDrawnSize({ width: naturalWidth, height: naturalHeight });
				}}
				src={source.src}
			/>
		</button>
	);
}
