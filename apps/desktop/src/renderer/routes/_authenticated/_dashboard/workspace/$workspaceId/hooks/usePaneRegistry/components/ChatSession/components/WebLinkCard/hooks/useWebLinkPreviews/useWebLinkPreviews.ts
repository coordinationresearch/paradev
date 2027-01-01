import { workspaceTrpc } from "@superset/workspace-client";
import type { WebLinkPreview } from "../../types";
import { saysOnlySite } from "../../utils/saysOnlySite";

/** How often a post's counts are asked for again while its card is on screen. */
const COUNTS_MS = 10 * 60_000;
/** A site that has not answered after this many asks is left as it is. */
const MOST_FALLBACK_READS = 6;

type Read = {
	data: { post?: { stats: object | null }; isBrief?: boolean } | undefined;
	dataUpdateCount: number;
};

const goesStale = ({ data, dataUpdateCount }: Read) =>
	Boolean(
		data?.post?.stats ||
			(data?.isBrief && dataUpdateCount < MOST_FALLBACK_READS),
	);

/** What the workspace's host read for each link, by its address; one with nothing to show is left out. */
export function useWebLinkPreviews(
	urls: readonly string[],
): ReadonlyMap<string, WebLinkPreview> {
	const reads = workspaceTrpc.useQueries((t) =>
		urls.map((url) =>
			t.linkPreview.get(
				{ url, image: true },
				{
					staleTime: ({ state }) =>
						goesStale(state) ? COUNTS_MS : Number.POSITIVE_INFINITY,
					retry: false,
					refetchInterval: ({ state }) =>
						goesStale(state) ? COUNTS_MS : false,
				},
			),
		),
	);
	const previews = new Map<string, WebLinkPreview>();
	urls.forEach((url, index) => {
		const data = reads[index]?.data;
		const title = data?.title?.trim();
		if (!data || !title) return;
		const preview: WebLinkPreview = {
			title,
			// A host older than these fields leaves them out.
			description: data.description?.trim() || null,
			image: data.image ?? null,
			iconDataUrl: data.iconDataUrl,
			post: data.post ?? null,
			isVideo: data.isVideo ?? false,
		};
		if (!saysOnlySite(url, preview)) previews.set(url, preview);
	});
	return previews;
}
