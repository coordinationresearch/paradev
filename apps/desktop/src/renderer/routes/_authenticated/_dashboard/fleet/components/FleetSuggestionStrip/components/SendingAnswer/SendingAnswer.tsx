import { useEffect, useState } from "react";

/** Most answers are in before this, and need no word. */
const SLOW_MS = 1000;

/** Says that a slow answer is on its way, since the agent's box is empty until it's in. */
export function SendingAnswer({ className }: { className: string }) {
	const [isSlow, setIsSlow] = useState(false);
	useEffect(() => {
		const timer = setTimeout(() => setIsSlow(true), SLOW_MS);
		return () => clearTimeout(timer);
	}, []);
	return (
		isSlow && (
			<output
				data-fleet-sending=""
				className={`${className} flex h-7 shrink-0 items-center px-2 text-muted-foreground text-xs`}
			>
				Sending
			</output>
		)
	);
}
