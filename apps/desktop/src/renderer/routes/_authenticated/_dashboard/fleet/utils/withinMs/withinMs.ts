/** Settles in time even when `run` ignores the signal: a batched request aborts only when all of its batch does. */
export async function withinMs<T>(
	ms: number,
	run: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
	const late = new AbortController();
	const { promise, reject } = Promise.withResolvers<never>();
	const timer = setTimeout(() => {
		late.abort();
		reject(new Error(`No answer in ${ms} ms`));
	}, ms);
	try {
		return await Promise.race([run(late.signal), promise]);
	} finally {
		clearTimeout(timer);
	}
}
