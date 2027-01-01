import type { MessageHit } from "main/lib/fleet-messages/find-messages";
import { scoreText } from "renderer/commandPalette/core/rankCommands";
import { addMessageHits } from "renderer/commandPalette/ui/WorkspaceList/utils/addMessageHits";
import {
	type BucketInputs,
	rankSwitcherRows,
	type SwitcherGroup,
	type SwitcherRow,
	searchable,
} from "renderer/commandPalette/ui/WorkspaceList/utils/bucketWorkspaces";

/** How many sessions ⌘K lists before the user types. */
export const JUST_IN_ROWS = 8;
/** Every row is a full React row and the list isn't virtualised. */
const MOST_ROWS = 150;
const EXACT = 100;

type SearchInputs = BucketInputs & { projectId: string | null };

export interface SearchSections<T extends BucketInputs> {
	/** Named so, or once named so, in the project the user is in. */
	here: SwitcherRow<T>[];
	elsewhere: SwitcherRow<T>[];
	/** Found by project, branch or pull request. */
	byDetail: SwitcherRow<T>[];
	/** Found only by what was said in them. */
	said: SwitcherRow<T>[];
	/** The best name's score, to set against the commands'. */
	best: number;
	hidden: number;
}

/** The sessions the user was last in, newest first, without the ones on screen. */
export function justIn<T extends BucketInputs>(
	groups: readonly SwitcherGroup<T>[],
	viewed: readonly string[],
	onScreen: ReadonlySet<string>,
): SwitcherRow<T>[] {
	const rows = new Map(
		groups.flatMap((group) =>
			group.rows.map((row) => [row.workspace.id, row] as const),
		),
	);
	return viewed
		.flatMap((id) => rows.get(id) ?? [])
		.filter((row) => !row.isCurrent && !onScreen.has(row.workspace.id))
		.slice(0, JUST_IN_ROWS);
}

/**
 * What ⌘K lists for the typed words: the project
 * the user is in first, then the sessions the user was last in, and the ones where the words
 * were only said at the end. An exact name leads its section.
 */
export function searchSections<T extends SearchInputs>(
	groups: SwitcherGroup<T>[],
	text: string,
	hits: ReadonlyMap<string, MessageHit>,
	viewed: readonly string[],
	projectId: string | null,
): SearchSections<T> {
	const places = new Map(viewed.map((id, place) => [id, place]));
	const named: { row: SwitcherRow<T>; keys: number[] }[] = [];
	const byDetail: SwitcherRow<T>[] = [];
	const said: SwitcherRow<T>[] = [];
	let best = 0;
	for (const row of addMessageHits(
		rankSwitcherRows(groups, text),
		groups,
		text,
		hits,
	)) {
		const { title, label } = searchable(row.workspace);
		const score = scoreText({ title, keywords: [label] }, text);
		best = Math.max(best, score);
		if (score === 0 && !row.said) byDetail.push(row);
		else if (row.said && !row.said.isFormerName) said.push(row);
		else {
			const keys = [
				// The user is already there, so another session with the name comes first.
				row.isCurrent ? 1 : 0,
				score === EXACT ? 0 : score > 0 ? 1 : 2,
				places.get(row.workspace.id) ?? viewed.length,
			];
			named.push({ row, keys });
		}
	}
	named.sort((a, b) => {
		const at = a.keys.findIndex((key, n) => key !== b.keys[n]);
		return at < 0 ? 0 : (a.keys[at] ?? 0) - (b.keys[at] ?? 0);
	});
	const isHere = ({ row }: (typeof named)[number]) =>
		projectId !== null && row.workspace.projectId === projectId;

	let room = MOST_ROWS;
	let hidden = 0;
	const fit = (rows: SwitcherRow<T>[]) => {
		const shown = rows.slice(0, room);
		room -= shown.length;
		hidden += rows.length - shown.length;
		return shown;
	};
	return {
		here: fit(named.filter(isHere).map(({ row }) => row)),
		elsewhere: fit(named.filter((one) => !isHere(one)).map(({ row }) => row)),
		byDetail: fit(byDetail),
		said: fit(said),
		best,
		hidden,
	};
}
