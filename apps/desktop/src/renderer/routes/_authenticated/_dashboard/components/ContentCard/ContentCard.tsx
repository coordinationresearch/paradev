import { type CSSProperties, type ReactNode, useState } from "react";
import { fleetContentClass } from "renderer/routes/_authenticated/_dashboard/fleet/utils/flatShell";
import { useTitleBarSlots } from "../../providers/TitleBarSlotsProvider";
import { RoundedClip } from "../RoundedClip";
import { BareContentCardContext } from "./context";

/**
 * Holds the open screen beside the sidebar. A screen that draws its own cards on the frame turns the card off with useBareContentCard.
 * A bare card's clip stays square: a rounded clip around the screen's own rounded clip costs a pane-sized GPU buffer per frame in flight.
 */
export function ContentCard({
	children,
}: {
	/** Unused while Fleet draws the shell flat; upstream rounds the joined edge. */
	joinsSidebar: boolean;
	children: ReactNode;
}) {
	const [isBare, setIsBare] = useState(false);
	const { setContentCard, isOverContent, rowHeight } = useTitleBarSlots();
	return (
		<div
			ref={setContentCard}
			data-fleet-screen={isBare ? undefined : ""}
			className={fleetContentClass(isBare)}
			style={
				isOverContent && rowHeight
					? ({
							marginTop: `-${rowHeight}`,
							"--tab-bar-inset": rowHeight,
						} as CSSProperties)
					: undefined
			}
		>
			<BareContentCardContext.Provider value={setIsBare}>
				<RoundedClip squareLeft={false} radiusClassName="">
					{children}
				</RoundedClip>
			</BareContentCardContext.Provider>
		</div>
	);
}
