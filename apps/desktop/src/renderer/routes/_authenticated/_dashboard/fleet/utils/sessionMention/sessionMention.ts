import type { FleetName } from "../names";
import { readName } from "../queue";
import { recentIds } from "../recentSessions";

interface MentionWorkspace {
	id: string;
	name: string;
	projectId: string | null;
	hostId: string;
	type: string;
	createdAt: Date;
	archivedAt?: number | null;
}

export interface SessionMention {
	name: string;
	href: string;
}

const MENTION =
	/\[((?:\\.|[^\\\]])+)\]\((https?:\/\/[^\s()?]+\/workspaces\/[\w-]+\?host=[\w-]+)\)/g;

/** What the agent gets for a session: a link that names it and the Mac it is on, which the chat draws as a live chip. */
export function sessionMentionText({ name, href }: SessionMention): string {
	return `[${name.replace(/[\\[\]]/g, "\\$&")}](${href})`;
}

/** The text with each session mention in it taken out as one. */
export function splitSessionMentions(
	text: string,
): (string | SessionMention)[] {
	const parts: (string | SessionMention)[] = [];
	let end = 0;
	for (const match of text.matchAll(MENTION)) {
		const [whole, name = "", href = ""] = match;
		if (match.index > end) parts.push(text.slice(end, match.index));
		parts.push({ name: name.replace(/\\(.)/g, "$1"), href });
		end = match.index + whole.length;
	}
	if (end < text.length) parts.push(text.slice(end));
	return parts;
}

/**
 * The open sessions "@" can name from `workspaceId`, on every Mac: the one the user
 * wrote to last first, then the newest. A project's own checkout is a session
 * only once the user wrote in it.
 */
export function mentionNames(
	workspaces: readonly MentionWorkspace[],
	projects: ReadonlyMap<string, Pick<FleetName, "name" | "image" | "color">>,
	times: Readonly<Record<string, number>>,
	workspaceId: string,
	webUrl: string,
): FleetName[] {
	const place = new Map(recentIds(times).map((id, at) => [id, at]));
	const last = place.size;
	return workspaces
		.filter(
			({ id, type, archivedAt }) =>
				id !== workspaceId &&
				archivedAt == null &&
				(type !== "local" || place.has(id)),
		)
		.sort(
			(a, b) =>
				(place.get(a.id) ?? last) - (place.get(b.id) ?? last) ||
				b.createdAt.getTime() - a.createdAt.getTime(),
		)
		.map(({ id, name, projectId, hostId }) => {
			const project = projects.get(projectId ?? "");
			const url = new URL(`/workspaces/${id}`, webUrl);
			url.searchParams.set("host", hostId);
			return {
				kind: "session",
				id,
				name: readName(name).title,
				hint: project?.name,
				image: project?.image,
				color: project?.color,
				href: url.toString(),
			};
		});
}
