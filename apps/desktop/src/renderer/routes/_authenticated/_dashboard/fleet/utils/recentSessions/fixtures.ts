/** Times that list these sessions in this order. */
export function storyTimes(ids: readonly string[]): Record<string, number> {
	return Object.fromEntries(ids.map((id, n) => [id, 1_000_000 - n]));
}
