import { expect, test } from "bun:test";
import { pictureSize } from "./pictureSize";

const base64 = (hex: string) =>
	Buffer.from(hex.replace(/\s/g, ""), "hex").toString("base64");

test("a PNG's size is in its first chunk", () => {
	const png = "89504e470d0a1a0a 0000000d 49484452 000004b0 00000320 0806000000";
	expect(pictureSize(base64(png))).toEqual({ width: 1200, height: 800 });
});

test("a JPEG's size is in its frame, after what comes before it", () => {
	const jpeg = "ffd8 ffe00004aabb ffc40004aabb ffc2000b08032004b0 03012200";
	expect(pictureSize(base64(jpeg))).toEqual({ width: 1200, height: 800 });
});

test("a picture cut short or of another kind has no known size", () => {
	expect(pictureSize(base64("ffd8 ffe0ffff aabb"))).toBeNull();
	expect(pictureSize(btoa("GIF89a and the rest of it"))).toBeNull();
	expect(pictureSize("")).toBeNull();
});
