import { expect, test } from "bun:test";
import type { WebLinkPreview } from "../../types";
import { saysOnlySite } from "./saysOnlySite";

const POST = "https://x.com/ada/status/123";
const page = (title: string, more?: Partial<WebLinkPreview>) => ({
	title,
	description: null,
	image: null,
	iconDataUrl: "data:image/png;base64,AA==",
	post: null,
	isVideo: false,
	...more,
});

test.each([
	[POST, "X", true],
	["https://docs.example.com/guide", "docs.example.com", true],
	["https://www.example.com/?utm_source=chat", "Example", true],
	["https://api.example.com/reference", "API", false],
	[POST, "Ada (@ada)", false],
])("%s titled %s", (url, title, expected) => {
	expect(saysOnlySite(url, page(title))).toBe(expected);
});

test("a description, a picture or a video is worth a card", () => {
	const image = { dataUrl: "data:image/png;base64,AA==", width: 1, height: 1 };
	expect(saysOnlySite(POST, page("X", { description: "hello" }))).toBe(false);
	expect(saysOnlySite(POST, page("X", { image }))).toBe(false);
	expect(saysOnlySite(POST, page("X", { isVideo: true }))).toBe(false);
});
