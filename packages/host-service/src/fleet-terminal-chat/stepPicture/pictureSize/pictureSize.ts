const HEAD_CHARS = 128 * 1024;
const PNG = "89504e470d0a1a0a";
/** The JPEG markers from C0 to CF that don't begin a frame. */
const NOT_FRAMES = new Set([0xc4, 0xc8, 0xcc]);

function jpegSize(bytes: Buffer) {
	for (let at = 2; at + 9 <= bytes.length && bytes[at] === 0xff; ) {
		const marker = bytes[at + 1] ?? 0;
		if (marker >= 0xc0 && marker <= 0xcf && !NOT_FRAMES.has(marker)) {
			return {
				width: bytes.readUInt16BE(at + 7),
				height: bytes.readUInt16BE(at + 5),
			};
		}
		at += 2 + bytes.readUInt16BE(at + 2);
	}
	return null;
}

/** How large a base64 PNG or JPEG is, from its first bytes. Null when they don't say. */
export function pictureSize(
	data: string,
): { width: number; height: number } | null {
	const bytes = Buffer.from(data.slice(0, HEAD_CHARS), "base64");
	if (bytes.length >= 24 && bytes.toString("hex", 0, 8) === PNG) {
		return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
	}
	return bytes[0] === 0xff && bytes[1] === 0xd8 ? jpegSize(bytes) : null;
}
