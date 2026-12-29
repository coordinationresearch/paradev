import {
	COPY_SECTIONS,
	type CopySection,
	type LaneFolder,
	type RowPlace,
	type RowPlacesState,
	type RowSection,
} from "../rowPlaces";

/** The edge of a row that the spot is on. */
export interface StepSpot {
	section: RowSection;
	id: string;
	edge: "top" | "bottom";
}

type Rows = Pick<RowPlacesState, "copies" | "lanes" | "laneFolders">;

/** 2 for the same folder, 1 for another in its project, 0 for elsewhere. */
function nearness(left?: LaneFolder, right?: LaneFolder): number {
	if (left?.projectId !== right?.projectId) return 0;
	return left?.sectionId === right?.sectionId ? 2 : 1;
}

function copySpot(
	section: CopySection,
	{ id, index }: RowPlace,
	{ copies, lanes }: Rows,
): StepSpot | null {
	if (index < 0) return null;
	const others = copies[section].filter((other) => other !== id);
	const at = Math.min(index, others.length);
	if (copies[section].indexOf(id) === at) return null;
	const below = others[at];
	if (below !== undefined) return { section, id: below, edge: "top" };
	const above = others[at - 1];
	if (above !== undefined) return { section, id: above, edge: "bottom" };
	// The section is empty and gone, so the spot is over the next row on screen.
	const later = [
		...COPY_SECTIONS.slice(COPY_SECTIONS.indexOf(section) + 1).map(
			(name) => [name, copies[name]] as const,
		),
		["lanes", lanes] as const,
	];
	for (const [name, ids] of later) {
		const first = ids.find((other) => other !== id);
		if (first !== undefined) return { section: name, id: first, edge: "top" };
	}
	return null;
}

function laneSpot(
	{ id, around, folder }: RowPlace,
	{ lanes, laneFolders }: Rows,
): StepSpot | null {
	const was = around?.indexOf(id) ?? -1;
	if (!around || was === -1) return null;
	const listed = new Set(lanes);
	const isListed = (other: string) => listed.has(other);
	const above = around.slice(0, was).findLast(isListed);
	const below = around.slice(was + 1).find(isListed);
	const at = lanes.indexOf(id);
	const isInPlace =
		at !== -1 &&
		nearness(laneFolders.get(id), folder) === 2 &&
		(lanes[at - 1] === above || lanes[at + 1] === below);
	if (isInPlace) return null;
	const isAboveNearer =
		above !== undefined &&
		(below === undefined ||
			nearness(laneFolders.get(above), folder) >
				nearness(laneFolders.get(below), folder));
	if (isAboveNearer) return { section: "lanes", id: above, edge: "bottom" };
	return below === undefined
		? null
		: { section: "lanes", id: below, edge: "top" };
}

/**
 * The spot ⌘↑ and ⌘↓ go on from when the open session's row is no longer
 * there: the user answered it and it moved, or it left the list.
 * In a project it is beside the nearest
 * old neighbor, in the old folder when one is left there. Null while its row is
 * still in place, and the steps go on from the row.
 */
export function stepSpotOf(
	state: Rows & Pick<RowPlacesState, "places" | "openId">,
): StepSpot | null {
	const place = state.places.find(({ id }) => id === state.openId);
	if (!place) return null;
	const { id, section, isAnswered } = place;
	const ids = section === "lanes" ? state.lanes : state.copies[section];
	if (!isAnswered && ids.includes(id)) return null;
	return section === "lanes"
		? laneSpot(place, state)
		: copySpot(section, place, state);
}

let last: { state: RowPlacesState; spot: StepSpot | null } | null = null;

/**
 * The edge of a row that shows the spot, until the user steps on. Every row asks, so
 * the spot is worked out once per change.
 */
export function stepEdgeOf(
	state: RowPlacesState,
	section: RowSection,
	id: string,
): StepSpot["edge"] | null {
	if (last?.state !== state) {
		const isStepping = state.places[0]?.id !== state.openId;
		last = { state, spot: isStepping ? null : stepSpotOf(state) };
	}
	const { spot } = last;
	return spot?.id === id && spot.section === section ? spot.edge : null;
}
