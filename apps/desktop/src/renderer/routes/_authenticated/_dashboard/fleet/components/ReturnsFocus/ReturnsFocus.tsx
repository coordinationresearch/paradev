import {
	type ComponentProps,
	useEffectEvent,
	useLayoutEffect,
	useRef,
} from "react";

/** A box that hands the focus on when it goes away with the focus inside. */
export function ReturnsFocus({
	onReturn,
	...props
}: ComponentProps<"div"> & { onReturn: () => void }) {
	const ref = useRef<HTMLDivElement>(null);
	const giveBack = useEffectEvent(onReturn);
	useLayoutEffect(() => {
		const box = ref.current;
		return () => {
			if (box?.contains(document.activeElement)) giveBack();
		};
	}, []);
	return <div ref={ref} {...props} />;
}
