export type TabArea = "center" | "right";
export interface TabStrip {
	ids: readonly string[];
	activeId: string | null;
}
export interface TabStop {
	area: TabArea;
	id: string;
}

/** The next tab over the main area's tabs and then the right sidebar's, around both ends. */
export function tabWalkStop({
	center,
	right,
	area,
	step,
}: {
	center: TabStrip;
	right: TabStrip;
	area: TabArea;
	step: 1 | -1;
}): TabStop | null {
	const stops: TabStop[] = [
		...center.ids.map((id) => ({ area: "center" as const, id })),
		...right.ids.map((id) => ({ area: "right" as const, id })),
	];
	const { activeId } = area === "right" ? right : center;
	const index = stops.findIndex(
		(stop) => stop.area === area && stop.id === activeId,
	);
	const from = index === -1 && step < 0 ? 0 : index;
	const next = stops[(from + step + stops.length) % stops.length];
	return next && next !== stops[index] ? next : null;
}
