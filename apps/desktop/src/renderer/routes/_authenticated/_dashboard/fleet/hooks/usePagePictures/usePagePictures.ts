import { useEffect, useState } from "react";
import type { FleetPagePicture } from "shared/types/fleet-pages";
import { fleetPageClient } from "../../utils/fleetPageClient";
import type { MentionedPage } from "../../utils/mentionedPage";

const NONE: readonly FleetPagePicture[] = [];

/** A private page's before and after, or its first picture. In memory only, as the page is private. */
export function usePagePictures(
	workspaceId: string,
	page: MentionedPage | null,
): readonly FleetPagePicture[] {
	const id = page?.source.kind === "private" ? page.source.page : null;
	const at = page?.at;
	const [read, setRead] = useState<{
		id: string;
		pictures: readonly FleetPagePicture[];
	} | null>(null);
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new version has new pictures
	useEffect(() => {
		if (!id) return;
		let isLeft = false;
		void fleetPageClient.pictures({ workspaceId, page: id }).then((answer) => {
			if (!isLeft && answer.ok) setRead({ id, pictures: answer.value });
		});
		return () => {
			isLeft = true;
		};
	}, [workspaceId, id, at]);
	return id && read?.id === id ? read.pictures : NONE;
}
