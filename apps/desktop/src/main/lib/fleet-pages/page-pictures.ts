import type { FleetPagePicture } from "shared/types/fleet-pages";

interface Picture {
	src: string;
	label: FleetPagePicture["label"];
}

const MAX_BYTES = 12 * 1024 * 1024;
/** What a page puts under its evidence. */
const DETAIL = /<section\b[^>]*\bclass="[^"]*\bdetail\b/i;
const MEDIA = /<(?:img|video)\b[^>]*>/gi;
const BEFORE = /(?<![a-z])before(?![a-z])/i;
const AFTER = /(?<![a-z])(?:after|now)(?![a-z])/i;

const attribute = (tag: string, name: string): string =>
	new RegExp(`\\s${name}="([^"]*)"`, "i").exec(tag)?.[1] ?? "";

/**
 * A page's before and after, or the first picture of how it is now. Fleet's
 * pages name the two in the file's name or in the words for the picture.
 */
export function pickPictures(html: string): Picture[] {
	const evidence = html.slice(0, DETAIL.exec(html)?.index);
	const all = [...evidence.matchAll(MEDIA)].flatMap(([tag]) => {
		const isVideo = /^<video/i.test(tag);
		const src = attribute(tag, isVideo ? "poster" : "src");
		if (!src || /^(?:[a-z][a-z0-9+.-]*:|\/)/i.test(src)) return [];
		const words = `${src} ${attribute(tag, "alt")}`;
		return [{ src, isBefore: BEFORE.test(words), isAfter: AFTER.test(words) }];
	});
	const before = all.find((picture) => picture.isBefore && !picture.isAfter);
	const after = all.find((picture) => picture.isAfter && !picture.isBefore);
	if (before && after) {
		return [
			{ src: before.src, label: "Before" },
			{ src: after.src, label: "After" },
		];
	}
	const only = all.find((picture) => picture !== before);
	return only ? [{ src: only.src, label: "" }] : [];
}

/** The pictures of a page that is being served, each a small data URL. */
export async function pagePictures(
	url: string,
	shrink: (bytes: Buffer, type: string) => string | null,
	timeoutMs: number,
): Promise<FleetPagePicture[]> {
	const get = async (path: string) => {
		const target = new URL(path, url).href;
		if (!target.startsWith(url)) throw new Error("outside the page");
		const response = await fetch(target, {
			signal: AbortSignal.timeout(timeoutMs),
			redirect: "error",
		});
		if (!response.ok) throw new Error(`status ${response.status}`);
		return response;
	};
	const picked = pickPictures(await (await get("")).text());
	const read = await Promise.all(
		picked.map(async ({ src, label }) => {
			const response = await get(src).catch(() => null);
			const type = response?.headers.get("content-type")?.split(";")[0] ?? "";
			const size = Number(response?.headers.get("content-length") ?? 0);
			if (!response || !type.startsWith("image/") || size > MAX_BYTES)
				return [];
			const small = shrink(Buffer.from(await response.arrayBuffer()), type);
			return small ? [{ src: small, label }] : [];
		}),
	);
	const pictures = read.flat();
	// Half of a pair, on its own, needs no name.
	return pictures.length === 1
		? pictures.map((picture) => ({ ...picture, label: "" }))
		: pictures;
}
