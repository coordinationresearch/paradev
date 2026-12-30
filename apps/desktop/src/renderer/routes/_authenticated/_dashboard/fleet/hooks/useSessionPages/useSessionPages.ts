import { PAGE_LIST_MAX_LIMIT } from "@superset/trpc/page-schema";
import { useMemo } from "react";
import { usePagesList } from "renderer/routes/_authenticated/_dashboard/hooks/usePagesList";
import { usePrivatePageList } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/PagesListPane/hooks/usePrivatePageList";
import { fleetPageClient } from "../../utils/fleetPageClient";
import type { MentionedPage } from "../../utils/mentionedPage";

const timeOf = (at: Date | string | null) => (at ? new Date(at).getTime() : 0);

/** Every page the session has, private and public. */
export function useSessionPages(workspaceId: string): readonly MentionedPage[] {
	const { pages: privatePages } = usePrivatePageList(
		fleetPageClient,
		workspaceId,
	);
	const { items: cloudPages } = usePagesList(
		{ workspaceId, limit: PAGE_LIST_MAX_LIMIT },
		{ staleTime: 60_000 },
	);
	return useMemo(
		() => [
			...(privatePages ?? []).map(
				({ page, title, updatedAt }): MentionedPage => ({
					title,
					source: { kind: "private", page },
					at: timeOf(updatedAt),
				}),
			),
			...cloudPages.map(
				({ id, slug, title, createdAt, updatedAt }): MentionedPage => ({
					title,
					source: { kind: "cloud", slug, pageId: id },
					at: timeOf(updatedAt),
					madeAt: timeOf(createdAt),
				}),
			),
		],
		[privatePages, cloudPages],
	);
}
