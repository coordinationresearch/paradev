import { Plural, Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/react";
import { FaInstagram, FaTiktok, FaXTwitter } from "react-icons/fa6";
import { useNow } from "renderer/hooks/useNow";
import type { WebLinkPost, WebLinkPreview } from "../../types";
import { CardPicture } from "../CardPicture";
import { PostCounts } from "./components/PostCounts";

const LOGOS = { x: FaXTwitter, instagram: FaInstagram, tiktok: FaTiktok };

/** A post in X's own layout: who wrote it, the words, the picture, then the counts. */
export function PostCard({
	post,
	preview: { image, isVideo },
}: {
	post: WebLinkPost;
	preview: WebLinkPreview;
}) {
	const { formatCompactRelativeTime } = useFormat();
	const now = useNow(60_000);
	const Logo = LOGOS[post.network];
	const { article, quote, photos, videos } = post;
	return (
		<span className="flex flex-col gap-2 px-3 py-2.5 text-sm leading-5">
			<span className="flex items-center gap-2">
				{post.faceDataUrl && (
					<img
						alt=""
						className="size-8 shrink-0 rounded-full bg-muted object-cover"
						draggable={false}
						src={post.faceDataUrl}
					/>
				)}
				<span className="flex min-w-0 flex-1 flex-col">
					{post.name && (
						<span className="truncate font-semibold leading-4">
							{post.name}
						</span>
					)}
					<span className="flex min-w-0 text-muted-foreground text-xs leading-4">
						<span className="truncate">@{post.handle}</span>
						{post.atMs !== null && (
							<span className="shrink-0 whitespace-pre">
								{` · ${formatCompactRelativeTime(post.atMs, now)}`}
							</span>
						)}
					</span>
				</span>
				<Logo aria-hidden="true" className="size-3.5 shrink-0 self-start" />
			</span>
			{post.text && (
				<span className="line-clamp-[8] whitespace-pre-wrap break-words">
					{post.text}
				</span>
			)}
			{article && (
				<span className="flex flex-col gap-0.5">
					<span className="line-clamp-2 break-words font-semibold">
						{article.title}
					</span>
					{article.text && (
						<span className="line-clamp-3 break-words text-muted-foreground">
							{article.text}
						</span>
					)}
				</span>
			)}
			{quote && (
				<span className="truncate text-muted-foreground text-xs">
					<Trans>
						Quoting @{quote.handle}: {quote.text.replace(/\s+/g, " ")}
					</Trans>
				</span>
			)}
			{image && (
				<CardPicture className="rounded-lg" image={image} isVideo={isVideo} />
			)}
			{photos + videos > 1 && (
				<span className="flex gap-2 text-muted-foreground text-xs">
					{photos > 0 && (
						<span>
							<Plural value={photos} one="# photo" other="# photos" />
						</span>
					)}
					{videos > 0 && (
						<span>
							<Plural value={videos} one="# video" other="# videos" />
						</span>
					)}
				</span>
			)}
			{post.stats && <PostCounts stats={post.stats} />}
		</span>
	);
}
