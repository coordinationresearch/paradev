type Kind = "newer" | "older";

/** One read at a time, each from what the one before it left. Only one "newer" waits. */
export function createReadQueue<T>(run: (kind: Kind) => Promise<T>) {
	let last: Promise<unknown> = Promise.resolve();
	let waiting: Promise<T> | null = null;
	return (kind: Kind): Promise<T> => {
		if (kind === "newer" && waiting) return waiting;
		const read = last.then(() => {
			if (kind === "newer") waiting = null;
			return run(kind);
		});
		if (kind === "newer") waiting = read;
		last = read.catch(() => {});
		return read;
	};
}
