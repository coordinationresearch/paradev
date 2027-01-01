import type { Terminal } from "@xterm/xterm";

/** The rows an agent draws on, without the empty ones under them. */
export function lastRows({
	buffer: { active },
	rows,
}: Pick<Terminal, "buffer" | "rows">): string[] {
	const shown = Array.from(
		{ length: rows },
		(_, row) =>
			active.getLine(active.baseY + row)?.translateToString(true) ?? "",
	);
	return shown.slice(0, shown.findLastIndex((row) => row.trim() !== "") + 1);
}
