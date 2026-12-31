import { CollapsibleContent } from "@superset/ui/collapsible";
import type { CSSProperties, ReactNode } from "react";
import { SPRINGS } from "renderer/routes/_authenticated/_dashboard/fleet/utils/spring";
import "./Fold.css";

const SPRING_STYLE = {
	"--fold-ms": `${SPRINGS.panel.ms}ms`,
	"--fold-ease": SPRINGS.panel.easing,
} as CSSProperties;

/** Fleet: what a row opens grows out of the row and closes back into it, as the app's steps do. */
export function Fold({
	children,
	moves = true,
}: {
	children: ReactNode;
	/** Off when something besides a press opened or closed it. */
	moves?: boolean;
}) {
	return (
		<CollapsibleContent
			className="chat-fold"
			data-moves={moves ? "" : undefined}
			style={SPRING_STYLE}
		>
			{children}
		</CollapsibleContent>
	);
}
