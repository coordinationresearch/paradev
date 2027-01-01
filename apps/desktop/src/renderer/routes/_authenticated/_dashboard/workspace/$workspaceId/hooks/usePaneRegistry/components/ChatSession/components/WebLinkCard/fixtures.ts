import {
	BANNER,
	ICON,
	SQUARE,
} from "../WebsiteHoverCard/components/WebsitePreviewCard/fixtures";
import type { WebLinkPreview } from "./types";

export const POST_URL = "https://x.com/ada/status/123";
export const SITE_URL = "https://docs.example.com/relay/backoff";

export const SITE: WebLinkPreview = {
	title: "Reconnect backoff in the relay",
	description:
		"How the relay and the desktop app agree on reconnect delays, with jitter, a ceiling and the legacy close code.",
	image: BANNER,
	iconDataUrl: ICON,
	post: null,
	isVideo: false,
};

export const POST: WebLinkPreview = {
	title: "Ada Lovelace (@ada)",
	description: "The engine weaves algebraic patterns",
	image: { ...BANNER, width: 1200, height: 900 },
	iconDataUrl: null,
	post: {
		network: "x",
		handle: "ada",
		name: "Ada Lovelace",
		text: "The engine weaves algebraic patterns\njust as the loom weaves flowers and leaves",
		article: null,
		quote: null,
		photos: 1,
		videos: 0,
		stats: { replies: 1, reposts: 0, likes: 19, views: 12_400 },
		atMs: Date.now() - 2 * 60 * 60_000,
		faceDataUrl: SQUARE.dataUrl,
	},
	isVideo: false,
};
