/**
 * Which tabs show in a row `room` wide, by index: the last ones, and the open
 * one in the first place when it isn't among them. `menu` is the width the
 * button for the others takes, only when there are others.
 */
export function tabsThatFit(
	widths: readonly number[],
	activeIndex: number,
	room: number,
	menu: number,
): number[] {
	const all = widths.map((_, index) => index);
	const total = widths.reduce((sum, width) => sum + width, 0);
	if (total <= room) return all;

	const last = (within: number, skip = -1) => {
		let used = 0;
		const before = widths.findLastIndex((width, index) => {
			if (index === skip) return true;
			used += width;
			return used > within;
		});
		return all.slice(before + 1);
	};
	const left = room - menu;
	const shown = last(left);
	const active = widths[activeIndex];
	if (active === undefined) return shown.length > 0 ? shown : all.slice(-1);
	if (shown.includes(activeIndex)) return shown;
	return [activeIndex, ...last(left - active, activeIndex)];
}
