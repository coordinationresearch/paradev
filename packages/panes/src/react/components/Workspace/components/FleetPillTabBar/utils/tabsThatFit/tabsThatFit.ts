/**
 * Which tabs show in a row `room` wide, by index: the first ones, and the open
 * one in the last place when it isn't among them. `menu` is the width the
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

	const first = (within: number, skip = -1) => {
		let used = 0;
		const end = widths.findIndex((width, index) => {
			if (index === skip) return true;
			used += width;
			return used > within;
		});
		return all.slice(0, end === -1 ? all.length : end);
	};
	const left = room - menu;
	const shown = first(left);
	const active = widths[activeIndex];
	if (active === undefined) return shown.length > 0 ? shown : all.slice(0, 1);
	if (shown.includes(activeIndex)) return shown;
	return [...first(left - active, activeIndex), activeIndex];
}
