import {
	type MessageHit,
	searchableWords,
} from "main/lib/fleet-messages/find-messages";
import { scoreText } from "../../../../core/rankCommands";
import {
	type BucketInputs,
	type SwitcherGroup,
	type SwitcherRow,
	searchable,
} from "../bucketWorkspaces/bucketWorkspaces";

const wasCalled = (hit: MessageHit, query: string) =>
	hit.isFormerName === true &&
	scoreText({ title: hit.before + hit.match + hit.after }, query) > 0;

/**
 * Fleet: the rows whose names match, then the ones that had such a name before,
 * then the ones that match by branch, project or pull request, then the ones
 * where the rest of the words were said, the user's own words before the
 * agent's. Each group keeps the list's order.
 */
export function addMessageHits<T extends BucketInputs>(
	named: SwitcherRow<T>[],
	groups: SwitcherGroup<T>[],
	query: string,
	hits: ReadonlyMap<string, MessageHit>,
): SwitcherRow<T>[] {
	if (!query.trim() || hits.size === 0) return named;
	const words = searchableWords(query);
	const byName = named.filter(
		(row) => scoreText({ title: searchable(row.workspace).title }, query) > 0,
	);
	const shown = new Set(byName.map((row) => row.workspace.id));
	const byKeyword = new Map(
		named
			.filter((row) => !shown.has(row.workspace.id))
			.map((row) => [row.workspace.id, row]),
	);
	const renamed: SwitcherRow<T>[] = [];
	const fromUser: SwitcherRow<T>[] = [];
	const agents: SwitcherRow<T>[] = [];
	for (const row of groups.flatMap((group) => group.rows)) {
		const hit = hits.get(row.workspace.id);
		if (!hit || shown.has(row.workspace.id)) continue;
		// The hit can answer the query typed a letter ago, so both the line it
		// shows and the words it found are checked again.
		const match = hit.match.toLowerCase();
		if (!words.some((word) => match.startsWith(word))) continue;
		if (byKeyword.has(row.workspace.id)) {
			if (!wasCalled(hit, query)) continue;
			byKeyword.delete(row.workspace.id);
		}
		const { title, keywords } = searchable(row.workspace);
		const all = { title, keywords: [...keywords, ...hit.found] };
		if (scoreText(all, query) === 0) continue;
		const rows = hit.isFormerName ? renamed : hit.fromUser ? fromUser : agents;
		rows.push({ ...row, said: hit });
	}
	return [...byName, ...renamed, ...byKeyword.values(), ...fromUser, ...agents];
}
