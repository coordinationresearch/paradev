"use client";

import * as PopoverPrimitive from "@radix-ui/react-popover";
import type * as React from "react";

import {
	MENU_PANEL_CLASS,
	MENU_POINTER_PADDING,
	menuOffset,
	revealFocusedRow,
} from "../../lib/menu";
import { cn } from "../../lib/utils";
import { MenuPointer } from "../MenuPointer";

function Popover({
	...props
}: React.ComponentProps<typeof PopoverPrimitive.Root>) {
	return <PopoverPrimitive.Root data-slot="popover" {...props} />;
}

function PopoverTrigger({
	...props
}: React.ComponentProps<typeof PopoverPrimitive.Trigger>) {
	return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />;
}

function PopoverContent({
	className,
	align = "center",
	sideOffset = 4,
	pointer: wantsPointer = true,
	asChild,
	onAnimationEnd,
	children,
	...props
}: React.ComponentProps<typeof PopoverPrimitive.Content> & {
	/** False for a panel that no button opens, or that opens beside its own menu. */
	pointer?: boolean;
}) {
	const pointer = wantsPointer && !asChild;
	return (
		<PopoverPrimitive.Portal>
			<PopoverPrimitive.Content
				data-slot="popover-content"
				data-menu-panel=""
				align={align}
				sideOffset={menuOffset(pointer, sideOffset)}
				arrowPadding={MENU_POINTER_PADDING}
				className={cn(
					MENU_PANEL_CLASS,
					"w-72 origin-(--radix-popover-content-transform-origin) p-4",
					className,
				)}
				asChild={asChild}
				onAnimationEnd={(event) => {
					revealFocusedRow(event);
					onAnimationEnd?.(event);
				}}
				{...props}
			>
				{pointer ? (
					<>
						<PopoverPrimitive.Arrow asChild>
							<MenuPointer />
						</PopoverPrimitive.Arrow>
						{children}
					</>
				) : (
					children
				)}
			</PopoverPrimitive.Content>
		</PopoverPrimitive.Portal>
	);
}

function PopoverAnchor({
	...props
}: React.ComponentProps<typeof PopoverPrimitive.Anchor>) {
	return <PopoverPrimitive.Anchor data-slot="popover-anchor" {...props} />;
}

export { Popover, PopoverTrigger, PopoverContent, PopoverAnchor };
