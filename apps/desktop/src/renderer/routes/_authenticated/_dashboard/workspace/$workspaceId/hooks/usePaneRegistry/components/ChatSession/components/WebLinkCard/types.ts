import type { WebsitePreviewImage } from "../WebsiteHoverCard/components/WebsitePreviewCard";

export type WebLinkPost = {
	network: "x" | "instagram" | "tiktok";
	handle: string;
	name: string | null;
	text: string;
	article: { title: string; text: string | null } | null;
	quote: { handle: string; text: string } | null;
	photos: number;
	videos: number;
	stats: {
		replies?: number;
		reposts?: number;
		likes?: number;
		views?: number;
	} | null;
	atMs: number | null;
	faceDataUrl: string | null;
};

export type WebLinkPreview = {
	title: string;
	description: string | null;
	image: WebsitePreviewImage | null;
	iconDataUrl: string | null;
	post: WebLinkPost | null;
	isVideo: boolean;
};
