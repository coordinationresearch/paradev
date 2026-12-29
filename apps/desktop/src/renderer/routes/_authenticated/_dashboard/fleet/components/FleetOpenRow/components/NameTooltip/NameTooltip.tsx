import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { type ReactNode, type RefObject, useState } from "react";

/** Between the tooltip and what it is over. */
const GAP = 4;

/** An item's whole name over its button, only while the button cuts it off. */
export function NameTooltip({
	name,
	nameRef,
	isOff = false,
	children,
}: {
	name: string;
	/** Where the button draws the name. */
	nameRef: RefObject<HTMLElement | null>;
	/** Something is open where it would show. */
	isOff?: boolean;
	children: ReactNode;
}) {
	const [isShown, setShown] = useState(false);
	const [offset, setOffset] = useState(GAP);
	return (
		<Tooltip
			open={isShown && !isOff}
			onOpenChange={(isShown) => {
				const box = nameRef.current;
				const isCut = box !== null && box.scrollWidth > box.clientWidth;
				setShown(isShown && isCut);
				const line = box?.closest("button");
				const list = line?.closest("ul");
				if (!line || !list) return;
				// Over the whole list, so it's never over another line.
				const above =
					line.getBoundingClientRect().top - list.getBoundingClientRect().top;
				setOffset(above + GAP);
			}}
		>
			<TooltipTrigger asChild>{children}</TooltipTrigger>
			<TooltipContent
				side="top"
				align="start"
				sideOffset={offset}
				className="max-w-md whitespace-pre-wrap"
			>
				{name}
			</TooltipContent>
		</Tooltip>
	);
}
