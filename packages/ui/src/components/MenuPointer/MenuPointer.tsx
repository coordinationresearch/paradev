import type { ComponentProps } from "react";

export const MENU_POINTER = { width: 14, height: 7 };

/** The app's menu pointer, drawn point down. Its fill covers the panel's line under its foot. */
export function MenuPointer(props: ComponentProps<"svg">) {
	return (
		<svg
			{...props}
			{...MENU_POINTER}
			viewBox={`0 0 ${MENU_POINTER.width} ${MENU_POINTER.height}`}
			aria-hidden="true"
			data-menu-pointer=""
			className="block overflow-visible"
		>
			<path d="M0 -1V0L5.6 5.6Q7 7 8.4 5.6L14 0V-1Z" className="fill-popover" />
			<path
				d="M0 -0.25L5.6 5.35Q7 6.75 8.4 5.35L14 -0.25"
				className="fill-none stroke-(--menu-line) [stroke-width:0.5]"
			/>
		</svg>
	);
}
