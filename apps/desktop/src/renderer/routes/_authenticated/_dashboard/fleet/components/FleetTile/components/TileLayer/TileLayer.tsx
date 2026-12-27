import type { CSSProperties, ReactNode } from "react";

/** As KeptTab hides a tab: it keeps its size and scroll, and isn't drawn. */
const HIDDEN: CSSProperties = {
	contentVisibility: "hidden",
	pointerEvents: "none",
};

/** One of a tile's views. Hidden, it stays loaded but takes no keys. */
export function TileLayer({
	isShown,
	children,
}: {
	isShown: boolean;
	children: ReactNode;
}) {
	return (
		<div
			inert={!isShown}
			className="absolute inset-0 flex flex-col"
			style={isShown ? undefined : HIDDEN}
		>
			{children}
		</div>
	);
}
