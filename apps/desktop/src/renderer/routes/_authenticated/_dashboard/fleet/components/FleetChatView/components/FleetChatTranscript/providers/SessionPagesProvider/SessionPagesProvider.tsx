import { createContext, type ReactNode, useContext, useMemo } from "react";
import { useSessionPages } from "../../../../../../hooks/useSessionPages";
import { fleetPageClient } from "../../../../../../utils/fleetPageClient";
import type { MentionedPage } from "../../../../../../utils/mentionedPage";

type ReadVersions = (page: MentionedPage) => Promise<number[] | null>;

interface SessionPagesHere {
	workspaceId: string;
	/** Whether this chat is the one the user's in. */
	isActive: boolean;
	pages: readonly MentionedPage[];
	/** When a private page's versions went up; null when it can't be read. */
	readVersions: ReadVersions;
}

const SessionPagesContext = createContext<SessionPagesHere>({
	workspaceId: "",
	isActive: false,
	pages: [],
	readVersions: async () => null,
});

export const useSessionPagesHere = () => useContext(SessionPagesContext);

/** Asks once for each version of a page, however many cards need it. */
function versionReader(workspaceId: string): ReadVersions {
	const asked = new Map<string, Promise<number[] | null>>();
	return ({ source, at }) => {
		if (source.kind !== "private") return Promise.resolve(null);
		const key = `${source.page}@${at}`;
		const known = asked.get(key);
		if (known) return known;
		const answer = fleetPageClient
			.history({ workspaceId, page: source.page })
			.then((read) => {
				if (!read.ok) {
					asked.delete(key);
					return null;
				}
				const { revisions, queued } = read.value;
				return [
					...revisions.map(({ committedAt }) => committedAt),
					...queued.map(({ queuedAt }) => queuedAt),
				].map((at) => Date.parse(at));
			});
		asked.set(key, answer);
		return answer;
	};
}

/** One reading of the session's pages for every card in its chat. */
export function SessionPagesProvider({
	workspaceId,
	isActive,
	children,
}: {
	workspaceId: string;
	isActive: boolean;
	children: ReactNode;
}) {
	const pages = useSessionPages(workspaceId);
	const readVersions = useMemo(() => versionReader(workspaceId), [workspaceId]);
	const here = useMemo(
		() => ({ workspaceId, isActive, pages, readVersions }),
		[workspaceId, isActive, pages, readVersions],
	);
	return (
		<SessionPagesContext.Provider value={here}>
			{children}
		</SessionPagesContext.Provider>
	);
}
