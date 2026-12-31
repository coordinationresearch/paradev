import type { ReactNode } from "react";
import type { SessionPreview } from "../../utils/sessionPreview";
import { CardQuestions } from "./components/CardQuestions";

/** What the user asked, how it turned out, and what settles it. To read only. */
export function FleetSessionPreview({
	preview,
	pictures,
}: {
	preview: SessionPreview;
	/** Drawn only in a stage that shows them. */
	pictures?: ReactNode;
}) {
	const { asked, result, asks, needs, note, noteTime, hasPictures } = preview;
	return (
		<>
			{asked && (
				<p className="line-clamp-3 break-words text-xs leading-4 text-muted-foreground">
					{asked}
				</p>
			)}
			{result && (
				<p className="line-clamp-6 break-words font-semibold text-[13px] leading-[18px]">
					{result}
				</p>
			)}
			{asks.length > 0 && <CardQuestions asks={asks} />}
			{hasPictures && pictures}
			{needs.map((need) => (
				<p
					key={need}
					className="line-clamp-5 break-words text-[13px] text-amber-700 leading-[18px] dark:text-amber-400"
				>
					{need}
				</p>
			))}
			{note && (
				<p
					className="text-muted-foreground text-xs"
					title={noteTime || undefined}
				>
					{note}
				</p>
			)}
		</>
	);
}
