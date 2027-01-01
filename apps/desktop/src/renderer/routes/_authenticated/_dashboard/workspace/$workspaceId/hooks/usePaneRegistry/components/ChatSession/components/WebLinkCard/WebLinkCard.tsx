import { cn } from "@superset/ui/utils";
import { useChatPaneActions } from "../../providers/ChatPaneActionsProvider";
import { LinkMenu } from "../LinkMenu";
import { PostCard } from "./components/PostCard";
import { SiteCard } from "./components/SiteCard";
import type { WebLinkPreview } from "./types";

/** Fleet: a web link drawn as what it points to, the way the app draws one (the user, 2026-12-30). */
export function WebLinkCard({
	className,
	findText,
	preview,
	url,
}: {
	preview: WebLinkPreview;
	url: string;
	className?: string;
	/** The words this card took the place of, for the find bar. */
	findText?: string;
}) {
	const { openLink } = useChatPaneActions();
	const { post } = preview;
	return (
		// A copied selection has the address the card stands for.
		<div
			className={cn("w-full max-w-md", className)}
			data-find-skip={findText === undefined ? "" : undefined}
			data-find-text={findText}
			data-source-text={url}
		>
			<LinkMenu href={url}>
				<a
					className="block overflow-hidden rounded-chat border border-border bg-card text-left font-sans text-foreground no-underline outline-none transition-colors hover:border-muted-foreground/30 focus-visible:ring-1 focus-visible:ring-ring"
					data-web-link-card=""
					href={url}
					onClick={(event) => {
						if (openLink?.(url, event)) event.preventDefault();
					}}
					rel="noreferrer"
					target="_blank"
				>
					{post ? (
						<PostCard post={post} preview={preview} />
					) : (
						<SiteCard preview={preview} url={url} />
					)}
				</a>
			</LinkMenu>
		</div>
	);
}
