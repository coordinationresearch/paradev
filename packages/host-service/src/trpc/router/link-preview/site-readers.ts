import { decodeHTML, decodeHTMLAttribute } from "entities";

/**
 * Fleet: sites whose own pages say little to a reader that isn't a browser,
 * read the way the user's the app app reads them (its link-previews.ts): X through
 * fxtwitter's JSON, YouTube and Vimeo through oEmbed, Instagram through its
 * embed page, and TikTok through oEmbed or its player's JSON.
 */
export type LinkPostStats = {
	replies?: number;
	reposts?: number;
	likes?: number;
	views?: number;
};

export type LinkPost = {
	network: "x" | "instagram" | "tiktok";
	handle: string;
	name: string | null;
	text: string;
	article: { title: string; text: string | null } | null;
	quote: { handle: string; text: string } | null;
	photos: number;
	videos: number;
	stats: LinkPostStats | null;
	atMs: number | null;
	faceDataUrl: string | null;
};

/** What a site's answer says, before its pictures are read. */
export type SiteAnswer = {
	title: string;
	description: string | null;
	post: Omit<LinkPost, "faceDataUrl"> | null;
	isVideo: boolean;
	/** Pictures to try, best first. */
	imageHrefs: string[];
	faceHref: string | null;
};

export type SiteReader = {
	url: string;
	accept: string;
	read: (body: string) => SiteAnswer | null;
};

type Json = Record<string, unknown>;

const MAX_POST_TEXT = 1000;
const MAX_TITLE = 300;
const JSON_TYPE = "application/json";
const X_HOST = /^((www|mobile)\.)?(x|twitter)\.com$/;
const TIKTOK_HOST = /^(www\.|m\.)?tiktok\.com$/;

const cut = (text: string, max: number) => {
	const characters = Array.from(text);
	return characters.length > max
		? `${characters.slice(0, max - 1).join("")}…`
		: text;
};
const isRecord = (value: unknown): value is Json =>
	typeof value === "object" && value !== null && !Array.isArray(value);
const record = (value: unknown): Json => (isRecord(value) ? value : {});
const words = (value: unknown): string | null =>
	typeof value === "string" && value.trim() ? value.trim() : null;

function parseJson(body: string): Json {
	try {
		return record(JSON.parse(body));
	} catch {
		return {};
	}
}

const authorTitle = (name: string | null, handle: string) =>
	name ? `${name} (@${handle})` : `@${handle}`;

/** X serves a photo at the size its address names; the original can pass the picture limit. */
function xPhoto(href: string): string {
	try {
		const url = new URL(href);
		if (url.hostname !== "pbs.twimg.com" || !url.pathname.startsWith("/media/"))
			return href;
		url.searchParams.set("name", "medium");
		return url.href;
	} catch {
		return href;
	}
}

export function readXPost(body: string): SiteAnswer | null {
	const tweet = record(parseJson(body).tweet);
	const author = record(tweet.author);
	const handle = words(author.screen_name);
	if (!handle || typeof tweet.text !== "string") return null;
	const name = words(author.name);
	const all = record(tweet.media).all;
	const media = Array.isArray(all) ? all.map(record) : [];
	const isMoving = (item: Json | undefined) =>
		item?.type === "video" || item?.type === "gif";

	const articleJson = record(tweet.article);
	const articleTitle = words(articleJson.title);
	const article = articleTitle
		? {
				title: cut(articleTitle, MAX_TITLE),
				text: words(
					cut(
						(words(articleJson.preview_text) ?? "")
							.replace(/^By @\w+\s*\n/i, "")
							.replace(/\s+/g, " "),
						MAX_POST_TEXT,
					),
				),
			}
		: null;
	const cover = words(
		record(record(articleJson.cover_media).media_info).original_img_url,
	);

	let text = tweet.text.trimEnd();
	// The card shows the photo or the article itself, so its link at the end says nothing.
	if (media.length > 0) text = text.replace(/https?:\/\/t\.co\/\w+$/, "");
	if (article) {
		text = text.replace(
			/https?:\/\/(?:www\.)?(?:x|twitter)\.com\/i\/article\/\d+\S*$/i,
			"",
		);
	}
	text = cut(text.trimEnd(), MAX_POST_TEXT);

	const quoteJson = record(tweet.quote);
	const quoteHandle = words(record(quoteJson.author).screen_name);
	const quoteText = words(quoteJson.text);

	const stats: LinkPostStats = {};
	for (const [to, from] of [
		["replies", "replies"],
		["reposts", "retweets"],
		["likes", "likes"],
		["views", "views"],
	] as const) {
		const count = tweet[from];
		if (Number.isSafeInteger(count) && Number(count) >= 0) {
			stats[to] = Number(count);
		}
	}
	const seconds = Number(tweet.created_timestamp);
	const first = media[0];
	const picture =
		words(first?.type === "photo" ? first.url : first?.thumbnail_url) ?? cover;
	return {
		title: authorTitle(name, handle),
		description: article?.title ?? words(text),
		post: {
			network: "x",
			handle,
			name,
			text,
			article,
			quote:
				quoteHandle && quoteText
					? { handle: quoteHandle, text: cut(quoteText, MAX_POST_TEXT) }
					: null,
			photos: media.filter((item) => item.type === "photo").length,
			videos: media.filter(isMoving).length,
			stats: Object.keys(stats).length > 0 ? stats : null,
			atMs:
				Number.isSafeInteger(seconds) && seconds > 0 ? seconds * 1000 : null,
		},
		isVideo: isMoving(first),
		imageHrefs: picture ? [xPhoto(picture)] : [],
		faceHref: words(author.avatar_url),
	};
}

/** A YouTube video's wide frames, in place of the oEmbed's, which pads it with black bars. */
function videoFrames(thumbnail: string | null): string[] {
	const id =
		thumbnail &&
		/^https:\/\/i\.ytimg\.com\/vi\/([\w-]+)\/hqdefault\.jpg$/.exec(
			thumbnail,
		)?.[1];
	if (id) {
		return ["maxresdefault", "mqdefault"].map(
			(size) => `https://i.ytimg.com/vi/${id}/${size}.jpg`,
		);
	}
	return thumbnail ? [thumbnail] : [];
}

export function readOembed(body: string): SiteAnswer | null {
	const json = parseJson(body);
	const title = words(json.title);
	if (!title) return null;
	const author = words(json.author_name);
	return {
		title: cut(title, MAX_TITLE),
		description: author && cut(author, MAX_TITLE),
		post: null,
		isVideo: json.type === "video",
		imageHrefs: videoFrames(words(json.thumbnail_url)),
		faceHref: null,
	};
}

export function readInstagramPost(
	body: string,
	isVideo: boolean,
): SiteAnswer | null {
	const handle = /class="UsernameText"[^>]*>([\w.]+)</.exec(body)?.[1];
	if (!handle) return null;
	const captionAt = body.indexOf('class="Caption"');
	const caption =
		captionAt === -1
			? ""
			: (body
					.slice(captionAt)
					.replace(/^[^>]*>/, "")
					.split(/<a class="CaptionComments|<\/div>/, 1)[0] ?? "");
	const text = decodeHTML(
		caption
			.replace(/<br\s*\/?>/gi, "\n")
			.replace(/<a class="CaptionUsername"[\s\S]*?<\/a>/, "")
			.replace(/<[^>]+>/g, ""),
	)
		.replace(/[ \t]+/g, " ")
		.replace(/\n{3,}/g, "\n\n")
		.trim();
	const tag = /<img\b[^>]*class="EmbeddedMediaImage"[^>]*>/.exec(body)?.[0];
	const src = tag && /\ssrc="([^"]+)"/.exec(tag)?.[1];
	return {
		title: `@${handle}`,
		description: words(cut(text, MAX_POST_TEXT)),
		post: {
			network: "instagram",
			handle,
			name: null,
			text: cut(text, MAX_POST_TEXT),
			article: null,
			quote: null,
			photos: isVideo ? 0 : 1,
			videos: isVideo ? 1 : 0,
			stats: null,
			atMs: null,
		},
		isVideo,
		imageHrefs: src ? [decodeHTMLAttribute(src)] : [],
		faceHref: null,
	};
}

function tiktokAnswer(
	handle: string,
	name: string | null,
	caption: string,
	isVideo: boolean,
	imageHrefs: string[],
): SiteAnswer {
	const text = cut(caption, MAX_POST_TEXT);
	return {
		title: authorTitle(name, handle),
		description: words(text),
		post: {
			network: "tiktok",
			handle,
			name,
			text,
			article: null,
			quote: null,
			photos: isVideo ? 0 : 1,
			videos: isVideo ? 1 : 0,
			stats: null,
			atMs: null,
		},
		isVideo,
		imageHrefs,
		faceHref: null,
	};
}

export function readTiktokVideo(
	body: string,
	handle: string,
): SiteAnswer | null {
	const json = parseJson(body);
	const thumbnail = words(json.thumbnail_url);
	// TikTok can answer with only a player, which says nothing to show.
	if (!thumbnail && !words(json.title)) return null;
	return tiktokAnswer(
		handle,
		words(json.author_name),
		words(json.title) ?? "",
		true,
		thumbnail ? [thumbnail] : [],
	);
}

export function readTiktokItem(
	body: string,
	isVideo: boolean,
): SiteAnswer | null {
	const items = parseJson(body).items;
	const item = record(Array.isArray(items) ? items[0] : null);
	const author = record(item.author_info);
	const handle = words(author.unique_id);
	if (!handle) return null;
	const video = record(item.video_info);
	const covers = [video.cover, video.origin_cover].flatMap((cover) => {
		const list = record(cover).url_list;
		return Array.isArray(list) ? list.flatMap((url) => words(url) ?? []) : [];
	});
	return tiktokAnswer(
		handle,
		words(author.nickname),
		words(item.desc) ?? "",
		isVideo,
		[...new Set(covers)].slice(0, 3),
	);
}

/** A TikTok share link, which names its video only once it redirects. */
export function isShareLink(url: URL): boolean {
	const host = url.hostname.toLowerCase();
	return (
		/^v[mt]\.tiktok\.com$/.test(host) ||
		(TIKTOK_HOST.test(host) && /^\/t\/\w+/.test(url.pathname))
	);
}

/** Where a link's preview is read when its own page won't do, or null for any other page. */
export function siteReader(url: URL): SiteReader | null {
	const host = url.hostname.toLowerCase();
	const { pathname } = url;

	if (X_HOST.test(host)) {
		const post = /^\/([^/]+)\/status\/(\d+)(?:\/|$)/.exec(pathname);
		return post
			? {
					url: `https://api.fxtwitter.com/${post[1]}/status/${post[2]}`,
					accept: JSON_TYPE,
					read: readXPost,
				}
			: null;
	}

	const site = host.replace(/^(www|m)\./, "");
	// A browser keeps what follows the # to itself, and so does this.
	const encoded = encodeURIComponent(url.href.split("#", 1)[0] ?? "");
	const isYouTube =
		site === "youtu.be"
			? /^\/[\w-]{6,}/.test(pathname)
			: site === "youtube.com" &&
				(pathname === "/watch"
					? url.searchParams.has("v")
					: /^\/(shorts|live)\/[\w-]+/.test(pathname));
	if (isYouTube) {
		return {
			url: `https://www.youtube.com/oembed?format=json&url=${encoded}`,
			accept: JSON_TYPE,
			read: readOembed,
		};
	}
	if (site === "vimeo.com" && /^\/\d+/.test(pathname)) {
		return {
			url: `https://vimeo.com/api/oembed.json?url=${encoded}`,
			accept: JSON_TYPE,
			read: readOembed,
		};
	}

	if (site === "instagram.com") {
		const post = /^\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]+)/.exec(pathname);
		if (!post) return null;
		const kind = post[1] === "reels" ? "reel" : post[1];
		return {
			url: `https://www.instagram.com/${kind}/${post[2]}/embed/captioned/`,
			accept: "text/html",
			read: (body) => readInstagramPost(body, kind !== "p"),
		};
	}

	if (TIKTOK_HOST.test(host)) {
		const post = /^\/@([\w.-]+)\/(video|photo)\/(\d{8,})/.exec(pathname);
		if (!post) return null;
		const [, handle = "", kind, id] = post;
		return kind === "video"
			? {
					url: `https://www.tiktok.com/oembed?url=${encodeURIComponent(`https://www.tiktok.com${pathname}`)}`,
					accept: JSON_TYPE,
					read: (body) => readTiktokVideo(body, handle),
				}
			: {
					url: `https://www.tiktok.com/player/api/v1/items?item_ids=${id}`,
					accept: JSON_TYPE,
					read: (body) => readTiktokItem(body, false),
				};
	}
	return null;
}

/**
 * These answer a reader they don't know with a sign-in page or no tags at all,
 * and answer the name Messages' own link previews send with the real ones.
 */
const PREVIEW_HOSTS =
	/(^|\.)(linkedin\.com|reddit\.com|redd\.it|amazon\.(com|ca|de|fr|es|it|in|co\.uk|co\.jp|com\.au|com\.mx)|youtube\.com|youtu\.be|tiktok\.com)$/;
const MESSAGES_AGENT =
	"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0";

export function userAgentFor(url: URL, own: string): string {
	return PREVIEW_HOSTS.test(url.hostname.toLowerCase()) ? MESSAGES_AGENT : own;
}
