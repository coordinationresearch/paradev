import { cn } from "@superset/ui/utils";
import { Play } from "lucide-react";
import { useState } from "react";
import type { WebsitePreviewImage } from "../../../WebsiteHoverCard/components/WebsitePreviewCard";

/** The tallest and widest shapes a picture keeps; past them it is cropped. */
const TALLEST = 4 / 5;
const WIDEST = 3;

/** A preview's picture across its card, at its own shape. */
export function CardPicture({
	className,
	image,
	isVideo,
}: {
	image: WebsitePreviewImage;
	isVideo: boolean;
	className?: string;
}) {
	const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
	if (brokenSrc === image.dataUrl) return null;
	const shape = Math.min(WIDEST, Math.max(TALLEST, image.width / image.height));
	return (
		<span className={cn("relative block overflow-hidden bg-muted", className)}>
			<img
				alt=""
				className="block max-h-96 w-full object-cover"
				draggable={false}
				onError={() => setBrokenSrc(image.dataUrl)}
				src={image.dataUrl}
				style={{ aspectRatio: shape }}
			/>
			{isVideo && (
				<span
					aria-hidden="true"
					className="absolute inset-0 m-auto flex size-11 items-center justify-center rounded-full bg-black/60 text-white"
				>
					<Play className="ml-0.5 size-5 fill-current" />
				</span>
			)}
		</span>
	);
}
