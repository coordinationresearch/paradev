import { displayHost } from "../../../../utils/displayHost";
import type { WebLinkPreview } from "../../types";
import { CardPicture } from "../CardPicture";

/** Narrower than this is a site's icon or logo, which would blur across the card. */
const PICTURE_MIN_WIDTH = 280;

/** A page: its picture, title and description over the site's name. */
export function SiteCard({
	preview: { title, description, image, iconDataUrl, isVideo },
	url,
}: {
	preview: WebLinkPreview;
	url: string;
}) {
	const picture = image && image.width >= PICTURE_MIN_WIDTH ? image : null;
	const mark = picture ? null : (image?.dataUrl ?? iconDataUrl);
	return (
		<>
			{picture && <CardPicture image={picture} isVideo={isVideo} />}
			<span className="flex items-center gap-3 px-3 py-2.5">
				{mark && (
					<img
						alt=""
						className="size-10 shrink-0 rounded-md object-contain"
						draggable={false}
						src={mark}
					/>
				)}
				<span className="flex min-w-0 flex-1 flex-col gap-0.5">
					<span className="line-clamp-2 break-words font-semibold text-sm leading-5">
						{title}
					</span>
					{description && (
						<span className="line-clamp-2 break-words text-muted-foreground text-xs leading-4">
							{description}
						</span>
					)}
					<span className="truncate text-muted-foreground text-xs leading-4">
						{displayHost(url)}
					</span>
				</span>
			</span>
		</>
	);
}
