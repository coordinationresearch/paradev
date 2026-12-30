export type FleetNameKind = "session" | "project" | "mac" | "model" | "person";

export interface FleetName {
	kind: FleetNameKind;
	id: string;
	name: string;
	/** Another name it is found by. */
	alias?: string;
	/** Said after the name in the menu. */
	hint?: string;
	/** A session's link, which the agent gets in place of "@Name". */
	href?: string;
	/** A project's icon, a Mac's symbol, or a model's maker. */
	image?: string | null;
	color?: string | null;
}

export interface FleetNameGroup {
	kind: FleetNameKind;
	title: string;
	names: FleetName[];
}

const GROUPS: readonly {
	kind: FleetNameKind;
	title: string;
	/** How many a bare "@" lists. */
	first: number;
}[] = [
	{ kind: "session", title: "Sessions", first: 6 },
	{ kind: "project", title: "Projects", first: 5 },
	{ kind: "mac", title: "Macs", first: 10 },
	{ kind: "model", title: "Models", first: 10 },
	{ kind: "person", title: "People", first: 5 },
];
const MOST_MATCHES = 6;
const INSIDE = 3;
const NO_MATCH = 4;

const plain = (text: string) =>
	text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** 0 when the query is the name, 1 when the name starts with it, 2 when a later word does, 3 when it is inside one. */
function rankOf(
	{ kind, name, alias = "", hint = "" }: FleetName,
	query: string,
): number {
	const ranks = [name, alias].map((text) => {
		// A session's name starts with an emoji.
		const at = plain(text).replace(/^[^\p{L}\p{N}]+/u, "");
		if (query && at === query) return 0;
		if (at.startsWith(query)) return 1;
		if (at.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(query)))
			return 2;
		return at.includes(query) ? INSIDE : NO_MATCH;
	});
	if (kind === "session" && plain(hint).startsWith(query)) ranks.push(INSIDE);
	return Math.min(...ranks);
}

/**
 * What "@" lists in a session's message box:
 * other sessions, projects, Macs, models and people, never files. The group with the best match comes
 * first, since Return picks the first row.
 */
export function matchNames(
	names: readonly FleetName[],
	typed: string,
): FleetNameGroup[] {
	const query = plain(typed);
	return GROUPS.map(({ kind, title, first }) => {
		const ranked = names
			.filter((name) => name.kind === kind)
			.map((name) => ({ name, rank: rankOf(name, query) }))
			.filter(({ rank }) => rank < NO_MATCH)
			.sort((a, b) => a.rank - b.rank)
			.slice(0, query ? MOST_MATCHES : first);
		return {
			best: ranked[0]?.rank ?? NO_MATCH,
			group: { kind, title, names: ranked.map(({ name }) => name) },
		};
	})
		.filter(({ best }) => best < NO_MATCH)
		.sort((a, b) => a.best - b.best)
		.map(({ group }) => group);
}

/** The longest of the names that `text` has right after the "@" at `at`. */
export function nameAt(
	names: readonly FleetName[],
	text: string,
	at: number,
): FleetName | null {
	let found: FleetName | null = null;
	for (const name of names) {
		const end = at + 1 + name.name.length;
		if (text.slice(at + 1, end) !== name.name) continue;
		if (/^[\p{L}\p{N}_]/u.test(text.slice(end))) continue;
		if (name.name.length > (found?.name.length ?? 0)) found = name;
	}
	return found;
}
