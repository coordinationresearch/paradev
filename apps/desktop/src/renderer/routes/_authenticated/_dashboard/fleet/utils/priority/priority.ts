import { folderStage } from "../orderSidebar";
import {
	type Priority,
	readName,
	STAGE_ICON,
	type Stage,
	stageFolderName,
} from "../queue";

/** The stage hook's folder for what the user keeps in view, as the tag ParaDev stores. */
export const PINNED_TAG = "📌 pinned";

export type PriorityAction = Priority | "pinned";

export interface PriorityState {
	mark: Priority | null;
	pinned: boolean;
}

interface Row {
	name: string;
	tags?: readonly string[] | null;
}

export interface PriorityPlan {
	/** The mark for the hook's `priority` command, or undefined to leave it. */
	level?: Priority | "normal";
	/** The folder tag to write once the mark is set, or undefined to leave it. */
	folder?: string | null;
	/** What the row shows until the Mac answers. */
	shown: { name: string; tags: string[] };
	label: string;
}

const MARK: Record<Priority, string> = { urgent: "🚨", high: "⭐" };
const MARK_PREFIX = /^(?:🚨|⭐)\u{FE0F}? /u;
const EMOJI_NEXT = /^[\u{2190}-\u{2BFF}\u{1F000}-\u{10FFFF}]/u;

const stageOfTags = (tags: Row["tags"]) =>
	(tags ?? []).map(folderStage).find((stage) => stage !== null) ?? null;

export function priorityState(row: Row): PriorityState {
	return {
		mark: readName(row.name).priority,
		pinned: stageOfTags(row.tags) === "pinned",
	};
}

/** The name without its mark, on either side of the stage icon. */
function unmarked(name: string): string {
	if (readName(name).priority === null) return name;
	if (MARK_PREFIX.test(name)) return name.replace(MARK_PREFIX, "");
	const at = name.indexOf(" ") + 1;
	return name.slice(0, at) + name.slice(at).replace(MARK_PREFIX, "");
}

/** Outside a stage folder, the stage shows as an icon before the name. */
function withStageIcon(name: string, tags: Row["tags"]): string {
	const stage = stageOfTags(tags);
	if (!stage || !(stage in STAGE_ICON) || readName(name).stage) return name;
	return EMOJI_NEXT.test(name) ? `${STAGE_ICON[stage as Stage]} ${name}` : name;
}

/**
 * What choosing `action` does. Urgent and Important turn themselves off when
 * chosen again and leave the row pinned, as "make this normal" does. Pinned
 * takes a pinned row, marked or not, back to its stage's folder: the hook
 * pins any marked row it finds in one.
 */
export function planPriority(row: Row, action: PriorityAction): PriorityPlan {
	const { mark, pinned } = priorityState(row);
	const tags = [...(row.tags ?? [])];
	const bare = unmarked(row.name);
	if (action === "pinned") {
		if (!pinned) {
			return {
				folder: PINNED_TAG,
				shown: { name: withStageIcon(row.name, tags), tags: [PINNED_TAG] },
				label: "Pinned",
			};
		}
		const { stage } = readName(bare);
		const folder = stage ? stageFolderName(stage) : null;
		const icon = stage ? `${STAGE_ICON[stage]} ` : "";
		return {
			...(mark ? { level: "normal" as const } : {}),
			folder,
			shown: {
				name: icon && bare.startsWith(icon) ? bare.slice(icon.length) : bare,
				tags: folder ? [folder] : [],
			},
			label: "Unpinned",
		};
	}
	if (mark === action) {
		return {
			level: "normal",
			shown: { name: bare, tags },
			label: action === "urgent" ? "No longer urgent" : "No longer important",
		};
	}
	const filed = tags.length === 0 || stageOfTags(tags) !== null;
	return {
		level: action,
		shown: {
			name: `${MARK[action]} ${withStageIcon(bare, tags)}`,
			tags: filed ? [PINNED_TAG] : tags,
		},
		label: action === "urgent" ? "Marked urgent" : "Marked important",
	};
}
