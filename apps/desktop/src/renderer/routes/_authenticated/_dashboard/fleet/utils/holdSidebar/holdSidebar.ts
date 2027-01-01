import type {
	DashboardSidebarProject,
	DashboardSidebarProjectChild,
	DashboardSidebarWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";

/**
 * `next` in `held`'s order: the items `held` shows and `next` still has keep
 * their places, and each item new to `next` goes in after the item it follows
 * there (first when it follows nothing kept).
 */
function mergeOrder<T>(
	held: readonly T[],
	next: readonly T[],
	keyOf: (item: T) => string,
	keep: (key: string) => boolean,
	isNew: (key: string) => boolean,
): T[] {
	const nextByKey = new Map(next.map((item) => [keyOf(item), item]));
	const out: T[] = [];
	for (const item of held) {
		const key = keyOf(item);
		if (keep(key)) out.push(nextByKey.get(key) ?? item);
	}
	let after = -1;
	for (const item of next) {
		const key = keyOf(item);
		const at = out.findIndex((kept) => keyOf(kept) === key);
		if (at >= 0) {
			after = at;
			continue;
		}
		if (!isNew(key)) continue;
		out.splice(after + 1, 0, item);
		after++;
	}
	return out;
}

/** `next` in the order `held` shows: a row that left goes, and a new one appears at its sorted place. */
export function holdRows<T extends { id: string }>(
	held: readonly T[] | null,
	next: T[],
): T[] {
	if (!held) return next;
	const heldIds = new Set(held.map((row) => row.id));
	const nextIds = new Set(next.map((row) => row.id));
	return mergeOrder(
		held,
		next,
		(row) => row.id,
		(id) => nextIds.has(id),
		(id) => !heldIds.has(id),
	);
}

const childKey = (child: DashboardSidebarProjectChild) =>
	child.type === "section"
		? `s:${child.section.id}`
		: `w:${child.workspace.id}`;

function rowsOf(
	children: readonly DashboardSidebarProjectChild[],
): Map<string, DashboardSidebarWorkspace> {
	const rows = new Map<string, DashboardSidebarWorkspace>();
	for (const child of children) {
		if (child.type === "workspace")
			rows.set(child.workspace.id, child.workspace);
		else
			for (const workspace of child.section.workspaces)
				rows.set(workspace.id, workspace);
	}
	return rows;
}

function sameChildren(
	a: readonly DashboardSidebarProjectChild[],
	b: readonly DashboardSidebarProjectChild[],
): boolean {
	return (
		a.length === b.length &&
		a.every((child, index) => {
			const other = b[index] as DashboardSidebarProjectChild;
			if (child.type !== other.type || childKey(child) !== childKey(other))
				return false;
			if (child.type === "workspace" || other.type === "workspace")
				return child === other;
			return (
				child.section.workspaces.length === other.section.workspaces.length &&
				child.section.workspaces.every(
					(workspace, at) => workspace === other.section.workspaces[at],
				)
			);
		})
	);
}

function holdChildren(
	held: readonly DashboardSidebarProjectChild[],
	next: readonly DashboardSidebarProjectChild[],
): DashboardSidebarProjectChild[] {
	const nextRows = rowsOf(next);
	const heldRows = rowsOf(held);
	const nextSections = new Map(
		next.flatMap((child) =>
			child.type === "section" ? [[child.section.id, child.section]] : [],
		),
	);
	// A row the user can see stays where it is, in whatever folder the data moved
	// it to; a row new to the project goes where the data puts it.
	const shownRow = (id: string) => nextRows.has(id);
	const newRow = (id: string) => !heldRows.has(id);
	const children = mergeOrder(
		held,
		next,
		childKey,
		(key) =>
			key.startsWith("s:")
				? nextSections.has(key.slice(2)) ||
					held.some(
						(child) =>
							child.type === "section" &&
							`s:${child.section.id}` === key &&
							child.section.workspaces.some((row) => shownRow(row.id)),
					)
				: shownRow(key.slice(2)),
		(key) => (key.startsWith("s:") ? true : newRow(key.slice(2))),
	);
	return children.map((child): DashboardSidebarProjectChild => {
		if (child.type === "workspace") {
			const workspace = nextRows.get(child.workspace.id) ?? child.workspace;
			return workspace === child.workspace
				? child
				: { type: "workspace", workspace };
		}
		const heldSection = held.find(
			(entry) =>
				entry.type === "section" && entry.section.id === child.section.id,
		);
		const nextSection = nextSections.get(child.section.id);
		const base = nextSection ?? child.section;
		const workspaces = mergeOrder(
			heldSection?.type === "section" ? heldSection.section.workspaces : [],
			nextSection?.workspaces ?? [],
			(workspace) => workspace.id,
			shownRow,
			newRow,
		).map((workspace) => nextRows.get(workspace.id) ?? workspace);
		return { type: "section", section: { ...base, workspaces } };
	});
}

/**
 * What the sidebar shows while the pointer is over it.
 * `held` is what it showed a moment ago and `next`
 * the newly sorted sidebar. Each row already shown keeps its folder and its
 * place, with its name and state from `next`; a row new to its project
 * appears at its sorted place; a closed row disappears. Folders, collapse
 * state and the project list come from `next`, folders keeping their places
 * too. With nothing held it is `next`, and a project that `next` already
 * shows the held way is `next`'s own object, so memoized rows keep their
 * identity.
 */
export function holdSidebar(
	held: readonly DashboardSidebarProject[] | null,
	next: DashboardSidebarProject[],
): DashboardSidebarProject[] {
	if (!held) return next;
	const heldById = new Map(held.map((project) => [project.id, project]));
	let changed = false;
	const shown = next.map((project) => {
		const before = heldById.get(project.id);
		if (!before) return project;
		const children = holdChildren(before.children, project.children);
		if (sameChildren(children, project.children)) return project;
		changed = true;
		return { ...project, children };
	});
	return changed ? shown : next;
}
