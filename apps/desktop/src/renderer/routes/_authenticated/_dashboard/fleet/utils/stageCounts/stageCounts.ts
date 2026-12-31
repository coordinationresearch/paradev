import type {
	DashboardSidebarProjectChild,
	DashboardSidebarSection,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { type FolderStage, folderStage } from "../orderSidebar";
import { readName, STAGE_ICON } from "../queue";

/** The stages a project row counts, in the folders' order. Parked is left out. */
export const COUNTED_STAGES = [
	"quick",
	"grill",
	"peek",
	"review",
	"done",
	"running",
	"scheduled",
] as const;
export type CountedStage = (typeof COUNTED_STAGES)[number];

const ASKS: ReadonlySet<string> = new Set(["quick", "grill", "review"]);
/** Clean mode counts Parked too where the user always shows it, so it has a switch. */
export type HeaderStage = CountedStage | "later";
const LABEL: Record<HeaderStage, string> = {
	quick: "Quick",
	grill: "Grill",
	review: "Review",
	peek: "Peek",
	done: "Done",
	running: "Running",
	scheduled: "Scheduled",
	later: "Parked",
};

/** One list's headings. */
export const KIND_LABEL: Record<HeaderStage | "none", string> = {
	...LABEL,
	none: "No stage",
};

export interface StageCount {
	stage: HeaderStage;
	icon: string;
	count: number;
	/** Workspaces marked 🚨 or ⭐; only an ask stage counts them. */
	marked: number;
}

export interface ProjectStageCounts {
	/** Each counted stage with at least one workspace, in `COUNTED_STAGES` order. */
	stages: StageCount[];
	/** Every workspace in the project, staged or not. */
	total: number;
}

/**
 * A workspace's stage: its folder's where it sits in a stage folder, else the
 * stage icon at the front of its name after any priority mark (rows in
 * Pinned or the user's own folders, and projects the hook doesn't put in folders).
 */
export function workspaceStage(
	name: string,
	folder: string | null,
): Exclude<FolderStage, "pinned"> | null {
	const fromFolder = folder === null ? null : folderStage(folder);
	if (fromFolder !== null && fromFolder !== "pinned") return fromFolder;
	return readName(name).stage;
}

/** Stage counts for rows whose stage is already known, as Priority's are. */
export function rowStageCounts(
	rows: readonly { name: string; stage: FolderStage | null }[],
	counted: readonly HeaderStage[] = COUNTED_STAGES,
): ProjectStageCounts {
	const counts = new Map<string, { count: number; marked: number }>();
	for (const { name, stage } of rows) {
		if (stage === null) continue;
		const entry = counts.get(stage) ?? { count: 0, marked: 0 };
		entry.count++;
		if (ASKS.has(stage) && readName(name).priority !== null) entry.marked++;
		counts.set(stage, entry);
	}
	const stages = counted.flatMap((stage): StageCount[] => {
		const entry = counts.get(stage);
		return entry
			? [
					{
						stage,
						icon: STAGE_ICON[stage],
						count: entry.count,
						marked: entry.marked,
					},
				]
			: [];
	});
	return { stages, total: rows.length };
}

/**
 * Stage counts for one project, from its data: a collapsed project or folder
 * still holds every workspace, so collapsing changes nothing.
 */
export function stageCounts(
	children: readonly DashboardSidebarProjectChild[],
): ProjectStageCounts {
	return rowStageCounts(
		children.flatMap((child) => {
			const [rows, folder] =
				child.type === "workspace"
					? [[child.workspace], null]
					: [child.section.workspaces, child.section.name];
			return rows.map(({ name }) => ({
				name,
				stage: workspaceStage(name, folder),
			}));
		}),
	);
}

/** The counts in words, for the row's hover text. */
export function describeStageCounts({
	stages,
	total,
}: ProjectStageCounts): string {
	const all = `${total} ${total === 1 ? "workspace" : "workspaces"}`;
	if (stages.length === 0) return all;
	const parts = stages.map(
		({ stage, count, marked }) =>
			`${count} ${LABEL[stage]}${marked > 0 ? ` (${marked} marked)` : ""}`,
	);
	return `${parts.join(", ")} · ${all}`;
}

type StageCountsRecord = Record<
	Exclude<HeaderStage, "later"> | "total",
	number
> & { later?: number };

/** Every counted stage with its count, zeros included, and the total. Parked is there only when counted. */
export function stageCountsRecord(
	counts: ProjectStageCounts,
): StageCountsRecord {
	const record = Object.fromEntries(
		COUNTED_STAGES.map((stage) => [stage, 0]),
	) as StageCountsRecord;
	for (const { stage, count } of counts.stages) record[stage] = count;
	record.total = counts.total;
	return record;
}

/**
 * The folder a stage count opens: the project's first folder of that stage,
 * or null where the stage's workspaces sit in no folder of their own.
 */
export function stageFolder(
	children: readonly DashboardSidebarProjectChild[],
	stage: HeaderStage,
): DashboardSidebarSection | null {
	for (const child of children) {
		if (child.type === "section" && folderStage(child.section.name) === stage)
			return child.section;
	}
	return null;
}
