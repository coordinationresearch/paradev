import { PageCommentsView } from "@superset/ui/page-comments";
import { type ComponentProps, useRef } from "react";
import { usePageGlass } from "./hooks/usePageGlass";

type GlassPageViewProps = Omit<
	ComponentProps<typeof PageCommentsView>,
	"glass"
>;

/** A page and its glass, which ends with the frame that the page answered from. */
export function GlassPageView(props: GlassPageViewProps) {
	const container = useRef<HTMLDivElement>(null);
	const glass = usePageGlass(container);
	return (
		<div ref={container} className="h-full w-full">
			<PageCommentsView {...props} glass={glass} />
		</div>
	);
}
