import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { pagePictures, pickPictures } from "./page-pictures";

describe("pickPictures", () => {
	test("finds the pair by file name or by words", () => {
		expect(
			pickPictures(
				'<img src="top.png" alt=""><img src="bar-before.png" alt=""><img alt="The bar now" src="bar.png">',
			),
		).toEqual([
			{ src: "bar-before.png", label: "Before" },
			{ src: "bar.png", label: "After" },
		]);
	});

	test("shows how it is now when only the old picture says which it is", () => {
		expect(
			pickPictures('<img src="before.png"><img src="phones.png" alt="Two">'),
		).toEqual([{ src: "phones.png", label: "" }]);
	});

	test("takes a video's still, and nothing from the detail or the web", () => {
		expect(
			pickPictures(
				'<img src="https://a.example/x.png"><video controls poster="clip.jpg" src="clip.mp4"></video><section class="detail"><img src="before.png"><img src="after.png"></section>',
			),
		).toEqual([{ src: "clip.jpg", label: "" }]);
		expect(pickPictures('<section class="detail"><img src="a.png">')).toEqual(
			[],
		);
	});
});

describe("pagePictures", () => {
	let server: ReturnType<typeof Bun.serve>;
	beforeAll(() => {
		server = Bun.serve({
			hostname: "127.0.0.1",
			port: 0,
			fetch: ({ url }) => {
				const { pathname } = new URL(url);
				if (pathname === "/v/")
					return new Response(
						'<img src="before.png"><img src="after.png"><img src="../other.png">',
					);
				if (pathname === "/v/after.png")
					return new Response("png", {
						headers: { "content-type": "image/png" },
					});
				return new Response("", { status: 404 });
			},
		});
	});
	afterAll(() => server.stop(true));

	test("keeps the picture it can read, and drops its half of the pair's name", async () => {
		const pictures = await pagePictures(
			`http://127.0.0.1:${server.port}/v/`,
			(bytes, type) => `${type}:${bytes}`,
			2_000,
		);
		expect(pictures).toEqual([{ src: "image/png:png", label: "" }]);
	});
});
