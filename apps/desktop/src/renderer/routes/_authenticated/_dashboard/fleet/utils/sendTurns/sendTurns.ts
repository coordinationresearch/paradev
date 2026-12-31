const lastTurns = new Map<string, Promise<void>>();

/**
 * Gives each message to a terminal its turn, so a short one can't pass one
 * whose files are still uploading, also after its chat closed and opened.
 */
export function takeSendTurn(terminalId: string) {
	const comes = lastTurns.get(terminalId) ?? Promise.resolve();
	const { promise, resolve } = Promise.withResolvers<void>();
	const ends = Promise.all([comes, promise]).then(() => {
		if (lastTurns.get(terminalId) === ends) lastTurns.delete(terminalId);
	});
	lastTurns.set(terminalId, ends);
	return { comes, end: resolve };
}
