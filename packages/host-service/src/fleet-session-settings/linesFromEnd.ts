import { closeSync, fstatSync, openSync, readSync } from "node:fs";

const FIRST_BYTES = 512 * 1024;
const MOST_BYTES = 32 * 1024 * 1024;

/** A file's lines, newest first. It reads further back only while more are asked for. */
export function* linesFromEnd(
	path: string,
	{ firstBytes = FIRST_BYTES, mostBytes = MOST_BYTES } = {},
): Generator<string> {
	const fd = openSync(path, "r");
	try {
		const { size } = fstatSync(fd);
		let end = size;
		let bytes = firstBytes;
		/** The line that `end` cut, whose start is further back. */
		let cut = Buffer.alloc(0);
		while (end > 0 && size - end < mostBytes) {
			const start = Math.max(0, end - bytes);
			const chunk = Buffer.alloc(end - start);
			readSync(fd, chunk, 0, chunk.length, start);
			const read = Buffer.concat([chunk, cut]);
			const from = start === 0 ? 0 : read.indexOf(0x0a) + 1;
			if (from === 0 && start > 0) {
				cut = read;
			} else {
				cut = read.subarray(0, from);
				const lines = read.toString("utf8", from).split("\n");
				for (const line of lines.reverse()) if (line) yield line;
			}
			end = start;
			bytes *= 4;
		}
	} finally {
		closeSync(fd);
	}
}
