const INDENT_PX = 14;
const MAX_INDENTS = 5;

export function rowIndent(depth: number): number {
	return Math.min(depth, MAX_INDENTS) * INDENT_PX;
}
