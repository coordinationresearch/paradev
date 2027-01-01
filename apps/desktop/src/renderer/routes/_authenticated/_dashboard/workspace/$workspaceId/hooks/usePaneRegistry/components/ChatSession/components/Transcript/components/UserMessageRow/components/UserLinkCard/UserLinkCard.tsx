import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { useWebLinkPreviews, WebLinkCard } from "../../../../../WebLinkCard";

/** Fleet: the card for the first link in the user's message, in the bubble's place when the message is only that link. */
export function UserLinkCard({
	beside,
	children,
	itemId,
	isWhole,
	url,
}: {
	/** The message's buttons, where they go beside the bubble and not under it. */
	beside: ReactNode;
	/** The message's bubble. */
	children: ReactNode;
	itemId: string;
	isWhole: boolean;
	url: string;
}) {
	const preview = useWebLinkPreviews([url]).get(url);
	return (
		<>
			{!(preview && isWhole) && children}
			{preview && (
				<div className={cn("mt-1 flex w-full", !beside && "mb-2")}>
					{isWhole && beside}
					<div
						className="ml-auto w-full max-w-md"
						data-find-item={isWhole ? itemId : undefined}
					>
						<WebLinkCard
							className="animate-block-fade motion-reduce:animate-none"
							findText={isWhole ? url : undefined}
							preview={preview}
							url={url}
						/>
					</div>
				</div>
			)}
		</>
	);
}
