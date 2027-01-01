import { describe, expect, it } from "bun:test";
import {
	readInstagramPost,
	readOembed,
	readTiktokItem,
	readTiktokVideo,
	readXPost,
	siteReader,
} from "./site-readers";

const readerUrl = (link: string) => siteReader(new URL(link))?.url ?? null;

describe("siteReader", () => {
	it.each([
		[
			"https://x.com/ada/status/123?s=46",
			"https://api.fxtwitter.com/ada/status/123",
		],
		[
			"https://mobile.twitter.com/ada/status/123/photo/1",
			"https://api.fxtwitter.com/ada/status/123",
		],
		["https://x.com/ada", null],
		["https://x.com.evil.example/ada/status/123", null],
		[
			"https://youtu.be/dQw4w9WgXcQ",
			"https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fyoutu.be%2FdQw4w9WgXcQ",
		],
		["https://www.youtube.com/@ada", null],
		[
			"https://vimeo.com/76979871",
			"https://vimeo.com/api/oembed.json?url=https%3A%2F%2Fvimeo.com%2F76979871",
		],
		[
			"https://www.instagram.com/ada/reels/DAb_1/",
			"https://www.instagram.com/reel/DAb_1/embed/captioned/",
		],
		["https://www.instagram.com/ada/", null],
		[
			"https://www.tiktok.com/@ada/photo/6718335390845095173",
			"https://www.tiktok.com/player/api/v1/items?item_ids=6718335390845095173",
		],
		["https://docs.example.com/guide", null],
	])("reads %s at %s", (link, expected) => {
		expect(readerUrl(link)).toBe(expected);
	});
});

describe("site answers", () => {
	const tweet = (fields: object) =>
		readXPost(
			JSON.stringify({
				tweet: { text: "hi", author: { screen_name: "ada" }, ...fields },
			}),
		);

	it("reads an X video's frame and counts its media", () => {
		expect(
			tweet({
				media: {
					all: [
						{ type: "video", url: "v.mp4", thumbnail_url: "https://a.test/f" },
						{ type: "photo", url: "https://a.test/p" },
					],
				},
				created_timestamp: 1798693643,
				quote: { text: "earlier", author: { screen_name: "bo" } },
			}),
		).toMatchObject({
			isVideo: true,
			imageHrefs: ["https://a.test/f"],
			post: {
				photos: 1,
				videos: 1,
				atMs: 1798693643000,
				quote: { handle: "bo", text: "earlier" },
				stats: null,
			},
		});
	});

	it("shows a long post's title and cover in place of its link", () => {
		expect(
			tweet({
				text: "https://x.com/i/article/42",
				article: {
					title: "On engines",
					preview_text: "By @ada\nThe engine weaves.",
					cover_media: {
						media_info: { original_img_url: "https://a.test/cover" },
					},
				},
			}),
		).toMatchObject({
			description: "On engines",
			imageHrefs: ["https://a.test/cover"],
			post: {
				text: "",
				article: { title: "On engines", text: "The engine weaves." },
			},
		});
	});

	it("answers null for anything that isn't a post", () => {
		expect(readXPost("<html>")).toBeNull();
		expect(readXPost('{"code":404}')).toBeNull();
		expect(readXPost("null")).toBeNull();
		expect(readOembed("{}")).toBeNull();
		expect(readInstagramPost("<html>log in</html>", false)).toBeNull();
		expect(readTiktokItem('{"items":[]}', true)).toBeNull();
		expect(readTiktokVideo('{"html":"<iframe>"}', "ada")).toBeNull();
	});

	it("uses a YouTube video's wide frames", () => {
		expect(
			readOembed(
				JSON.stringify({
					title: "The song",
					author_name: "Ada",
					type: "video",
					thumbnail_url: "https://i.ytimg.com/vi/abc_1/hqdefault.jpg",
				}),
			),
		).toMatchObject({
			description: "Ada",
			isVideo: true,
			imageHrefs: [
				"https://i.ytimg.com/vi/abc_1/maxresdefault.jpg",
				"https://i.ytimg.com/vi/abc_1/mqdefault.jpg",
			],
		});
	});

	it("reads an Instagram embed's author, words and picture", () => {
		const embed =
			'<span class="UsernameText">ada.l</span>' +
			'<img class="EmbeddedMediaImage" alt="" src="https://cdn.test/a.jpg?x=1&amp;y=2">' +
			'<div class="Caption"><a class="CaptionUsername" href="#">ada.l</a><br/>Tea &amp; engines<br>today<a class="CaptionComments" href="#">View all</a></div>';
		expect(readInstagramPost(embed, false)).toMatchObject({
			imageHrefs: ["https://cdn.test/a.jpg?x=1&y=2"],
			post: { handle: "ada.l", text: "Tea & engines\ntoday", photos: 1 },
		});
	});
});
