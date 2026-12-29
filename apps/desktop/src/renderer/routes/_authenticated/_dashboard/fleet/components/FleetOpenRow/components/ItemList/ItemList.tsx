import { cn } from "@superset/ui/utils";
import type { MouseEvent } from "react";
import type { FleetActionItems } from "../../../../utils/fleetActions";
import { OpenLine } from "../OpenLine";

/** Three lines. */
const MAX_HEIGHT = 84;

/** Everything to open, over the row. Three lines show, or as many as fit, and the rest scrolls. */
export function ItemList({
	id,
	className,
	items,
	markClassName,
	room,
	minWidth,
	isAimed,
	onReturnFocus,
}: {
	id: string;
	className: string;
	items: FleetActionItems;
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
						markClassName={markClassName}
						isAimed={isAimed}
						onReturnFocus={onReturnFocus}
					/>
				</li>
			))}
		</ul>
	);
}
