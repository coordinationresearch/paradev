import { cn } from "@superset/ui/utils";
import type { ComponentProps } from "react";
import { keepsFocus } from "../../../../utils/swallowHeld";
import { FleetKeys } from "../../../FleetKeys";
import { HeldKeyBox } from "../../../FleetOpenRow/components/HeldKeyBox";

/** The app's round button at a card's corner. The blue one is the main one, with the key that presses it. */
export function CardButton({
	isMain = false,
	hint,
	onReturnFocus,
	children,
	...props
}: ComponentProps<"button"> & {
	isMain?: boolean;
	/** The key that does the same now. */
	hint?: string;
	onReturnFocus: () => void;
}) {
	return (
		<HeldKeyBox className="shrink-0" onReturnFocus={onReturnFocus}>
			<button
				type="button"
				className={cn(
					"flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 font-semibold text-xs aria-disabled:opacity-50",
					isMain
						? "bg-[#0078ff] bg-linear-to-b from-white/14 to-transparent text-white shadow-[0_1px_1.5px_rgb(0_0_0/.22)] hover:bg-[#1f88ff]"
						: "bg-black/6 text-foreground hover:bg-black/10 dark:bg-white/11 dark:hover:bg-white/15",
				)}
				{...keepsFocus}
				{...props}
			>
				{children}
				{hint && (
					<FleetKeys
						data-fleet-card-key=""
						keys={hint}
						tone={isMain ? "onBlue" : "plain"}
					/>
				)}
			</button>
		</HeldKeyBox>
	);
}
