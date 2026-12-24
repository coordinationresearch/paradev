import { type Priority, readName, splitMark } from "../queue";
import { splitTag } from "../rowName";

const MARK = { urgent: "🚨", high: "⭐" } as const;

/** The stage hook's own parts of a name, around the part that is the user's. */
function parts(name: string): {
	priority: Priority | null;
	stage: string;
	own: string;
	tag: string;
} {
	const { priority, title: own } = readName(name);
	const { label, tag } = splitTag(name);
	const lead = label.endsWith(own)
		? label.slice(0, label.length - own.length)
		: "";
	const stage = lead.replace(/(?:🚨|⭐)\uFE0F?/gu, "").trim();
	return { priority, stage, own, tag };
}

/**
 * What the session bar's rename box holds: the name without the stage icon
 * and the tag, which the stage hook redraws, and without the priority mark.
 * The box opens with its text selected, so a mark in it would go with the
 * first key, and the session would quietly stop being urgent.
 */
export function editableName(name: string): string {
	return parts(name).own;
}

/**
 * The mark and stage icon drawn in front of the open box, so they stay put
 * while the name beside them is edited.
 */
export function editPrefix(name: string): string {
	const { priority, stage } = parts(name);
	return [priority && MARK[priority], stage].filter(Boolean).join(" ");
}

/**
 * The full name to save for what was typed, with the mark, stage icon and tag
 * the name has now: any may have moved while the box was open. A mark typed
 * into the box replaces the one it had. Null when there is nothing to save.
 */
export function renamedTo(name: string, typed: string): string | null {
	const { priority, stage, own, tag } = parts(name);
	const next = typed.replace(/\s+/gu, " ").trim();
	const typedName = splitMark(next);
	const mark = typedName.priority ?? priority;
	if (!next || (typedName.rest === own && mark === priority)) return null;
	return [mark && MARK[mark], stage, typedName.rest, tag]
		.filter(Boolean)
		.join(" ");
}
