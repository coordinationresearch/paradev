import { useEffect, useMemo, useState } from "react";
import type { MentionedPage } from "../../../../../../../../../../utils/mentionedPage";
import { keyOf } from "../../../../../../../../../../utils/tileViews";
import { useSessionPagesHere } from "../../../../../../providers/SessionPagesProvider";
import { pageAsOf } from "../../utils/pageAsOf";

/** The page a closing line meant, whatever has gone up since. */
export function useClosingPage(
	line: string,
	startedAt: number,
	writtenAt: number,
): MentionedPage | null {
	const { pages, readVersions } = useSessionPagesHere();
	// A page's versions from before the line don't change, so each page is asked once.
	const [versions, setVersions] = useState<
		ReadonlyMap<string, readonly number[]>
	>(new Map());
	const { page, unread } = useMemo(() => {
		const unread: MentionedPage[] = [];
		const page = pageAsOf(line, pages, startedAt, writtenAt, (page) => {
			const known =
				page.madeAt === undefined
					? versions.get(keyOf(page.source))
					: [page.madeAt];
			if (!known) unread.push(page);
			return known;
		});
		return { page, unread };
	}, [line, pages, startedAt, writtenAt, versions]);

	useEffect(() => {
		let isLeft = false;
		for (const page of unread) {
			void readVersions(page).then((times) => {
				if (isLeft || !times) return;
				setVersions((before) => new Map(before).set(keyOf(page.source), times));
			});
		}
		return () => {
			isLeft = true;
		};
	}, [unread, readVersions]);

	const [last, setLast] = useState<string | null>(null);
	const key = page ? keyOf(page.source) : null;
	if (page !== undefined && key !== last) setLast(key);
	if (page !== undefined) return page;
	return pages.find(({ source }) => keyOf(source) === last) ?? null;
}
