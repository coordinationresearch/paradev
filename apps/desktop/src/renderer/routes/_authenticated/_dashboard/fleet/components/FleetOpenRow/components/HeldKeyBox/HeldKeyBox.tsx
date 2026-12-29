import { type ReactNode, useRef } from "react";
import { swallowHeld } from "../../../../utils/swallowHeld";
import { ReturnsFocus } from "../../../ReturnsFocus";

/** A button's box. A Space held on it types nothing where the focus goes, until the user lets go of Space. */
export function HeldKeyBox({
	className,
	onReturnFocus,
	children,
}: {
	className?: string;
	onReturnFocus: () => void;
	children: ReactNode;
}) {
	const space = useRef<KeyboardEvent | null>(null);
	const leave = () => {
		if (space.current) swallowHeld(space.current);
		space.current = null;
	};
	return (
		<ReturnsFocus
			className={className}
			onReturn={() => {
				leave();
				onReturnFocus();
			}}
			onBlur={leave}
			onKeyDown={(event) => {
				if (event.key === " ") space.current = event.nativeEvent;
			}}
			onKeyUp={({ code, key }) => {
				const held = space.current;
				// ⌥ changes what the same key types.
				if (held?.code ? held.code === code : key === " ") space.current = null;
			}}
		>
			{children}
		</ReturnsFocus>
	);
}
