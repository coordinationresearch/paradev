import type { ReactNode } from "react";
import { markdownText } from "../../../Transcript/utils/transcriptFind/utils/markdownText";
import { useWebLinkPreviews, WebLinkCard } from "../../../WebLinkCard";
import { type BlockPart, partsToDraw } from "../../utils/linkLines";

/** A block with links alone on their lines: each line gives way to its card once the page is read. */
export function LinkLinesBlock({
	parts,
	renderText,
}: {
	parts: readonly BlockPart[];
	renderText: (text: string, isFirst: boolean) => ReactNode;
}) {
	const urls = [
		...new Set(
			parts.flatMap((part) => (part.kind === "link" ? [part.url] : [])),
		),
	];
	const previews = useWebLinkPreviews(urls);
	const drawn = partsToDraw(parts, (url) => previews.has(url));
	return (
		<div className="flex min-w-0 flex-col gap-3">
			{drawn.map((part, index) => {
				const preview = part.kind === "link" && previews.get(part.url);
				return preview ? (
					<WebLinkCard
						className="animate-block-fade motion-reduce:animate-none"
						findText={markdownText(part.text)}
						key={`${index}:${part.url}`}
						preview={preview}
						url={part.url}
					/>
				) : (
					// biome-ignore lint/suspicious/noArrayIndexKey: a settled block's parts never move
					<div className="min-w-0" key={index}>
						{renderText(part.text, index === 0)}
					</div>
				);
			})}
		</div>
	);
}
