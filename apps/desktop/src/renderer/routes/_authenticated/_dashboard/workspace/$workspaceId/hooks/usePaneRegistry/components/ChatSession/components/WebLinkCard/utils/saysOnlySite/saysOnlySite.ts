import { displayHost } from "../../../../utils/displayHost";
import type { WebLinkPreview } from "../../types";

/**
 * Whether all that could be read is the site's own name, as from a post nobody
 * could open. The link says more than that card would.
 */
export function saysOnlySite(
	url: string,
	{ title, description, image, isVideo, post }: WebLinkPreview,
): boolean {
	if (post || description || image || isVideo) return false;
	const host = displayHost(url);
	const name = title.toLowerCase();
	return name === host || name === host.split(".").at(-2);
}
