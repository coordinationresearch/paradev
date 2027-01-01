import { cn } from "@superset/ui/utils";
import type { MouseEvent } from "react";
import type { FleetActionItems } from "../../../../utils/fleetActions";
import { OpenLine } from "../OpenLine";

const LINE = 28;
/** Three lines. */
const MAX_HEIGHT = 84;

/** How high the list is with room for it. */
export const listHeight = (count: number) => Math.min(count * LINE, MAX_HEIGHT);

/** Everything to open, over the row. Three lines show, or as many as fit, and the rest scrolls. */
export function ItemList({
	id,
	className,
	items,
	isPill,
	markClassName,
	room,
	minWidth,
	isAimed,
	onReturnFocus,
}: {
	id: string;
	className: string;
	items: FleetActionItems;
	isPill: boolean;
	markClassName: string;
	/** The height there is over the row. */
	room: number | undefined;
	minWidth: number | undefined;
	isAimed: (event: MouseEvent) => boolean;
	onReturnFocus: () => void;
}) {
	return (
		<ul
			id={id}
			className={cn("overflow-y-auto", className)}
			style={{ maxHeight: Math.min(MAX_HEIGHT, room ?? MAX_HEIGHT), minWidth }}
		>
			{items.map((item) => (
				<li key={item.id}>
					<OpenLine
						action={item}
						isPill={isPill}
						markClassName={markClassName}
						isAimed={isAimed}
						onReturnFocus={onReturnFocus}
					/>
				</li>
			))}
		</ul>
	);
}
