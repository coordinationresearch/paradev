import type { ReactNode } from "react";
import { keepsFocus } from "../../../../../../utils/swallowHeld";

/** A word to press beside why an answer didn't go. The message box keeps the focus. */
export function UnsentButton({
	onClick,
	children,
}: {
	onClick: () => void;
	children: ReactNode;
}) {
	return (
		<button
			type="button"
			className="rounded-sm text-foreground/80 hover:text-foreground"
			{...keepsFocus}
			onClick={onClick}
		>
			{children}
		</button>
	);
}
