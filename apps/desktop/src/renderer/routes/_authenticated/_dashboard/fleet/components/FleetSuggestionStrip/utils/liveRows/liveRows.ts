import { ROWS_ABOVE } from "@superset/shared/fleet-answer-box";
import type { Terminal } from "@xterm/xterm";

/** The rows on the screen, under up to `ROWS_ABOVE` that scrolled off it. Null while the user has scrolled up. */
export function liveRows({
	buffer: { active },
	rows,
}: Terminal): { rows: string[]; above: number } | null {
	if (active.viewportY !== active.baseY) return null;
	// In a short pane the sign that the agent works may have scrolled off the top.
	const above = Math.min(ROWS_ABOVE, active.baseY);
	const from = active.baseY - above;
	return {
		rows: Array.from(
			{ length: above + rows },
			(_, n) => active.getLine(from + n)?.translateToString(true) ?? "",
		),
		above,
	};
}
