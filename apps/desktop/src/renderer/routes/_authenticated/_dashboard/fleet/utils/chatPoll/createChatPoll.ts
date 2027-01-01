/**
 * Reads again `everyMs` after each read, or at once when `poke` says there is
 * more. A poke during a read gets one more read after it.
 */
export function createChatPoll({
	read,
	everyMs,
}: {
	read: () => Promise<void>;
	everyMs: number;
}) {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let isReading = false;
	let hasMore = false;
	let isOver = false;
	const poll = async () => {
		clearTimeout(timer);
		isReading = true;
		hasMore = false;
		await read();
		isReading = false;
		if (isOver) return;
		if (hasMore) void poll();
		else timer = setTimeout(poll, everyMs);
	};
	void poll();
	return {
		poke() {
			if (isOver) return;
			if (isReading) hasMore = true;
			else void poll();
		},
		stop() {
			isOver = true;
			clearTimeout(timer);
		},
	};
}
