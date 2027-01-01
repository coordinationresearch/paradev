import { useEffect, useState } from "react";
import { savedCopies } from "renderer/lib/terminal/saved-copies-files";
import { terminalRuntimeRegistry } from "renderer/lib/terminal/terminal-runtime-registry";

/** A pane whose copy takes longer than this to read opens without it. */
const LOAD_LIMIT_MS = 250;

/**
 * Whether the terminal's copy is ready for its pane to mount on. "loading" for
 * a moment at most, and only for a terminal that may have one.
 */
export function useSavedCopy(
	terminalId: string,
	saved: boolean,
): "loading" | "copy" | "none" {
	const [state, setState] = useState<"loading" | "copy" | "none">(() => {
		if (terminalRuntimeRegistry.has(terminalId)) return "none";
		if (savedCopies.peek(terminalId)) return "copy";
		return saved || savedCopies.savedInThisRun(terminalId) ? "loading" : "none";
	});
	const [needed] = useState(state !== "none");

	useEffect(() => {
		if (!needed) return;
		let gone = false;
		const limit = setTimeout(() => {
			setState((now) => (now === "loading" ? "none" : now));
		}, LOAD_LIMIT_MS);
		void savedCopies.load(terminalId).then((copy) => {
			clearTimeout(limit);
			if (gone) savedCopies.release(terminalId);
			else setState(copy ? "copy" : "none");
		});
		return () => {
			gone = true;
			clearTimeout(limit);
			savedCopies.release(terminalId);
		};
	}, [needed, terminalId]);

	return state;
}
