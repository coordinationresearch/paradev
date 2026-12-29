let current: string | null = null;

/**
 * The website pane whose key is being replayed. A website takes the keyboard
 * with no focus event here, so the document still points at the pane before it.
 */
export const keyPane = () => current;

export function replayFromPane<T>(paneId: string, replay: () => T): T {
	current = paneId;
	try {
		return replay();
	} finally {
		current = null;
	}
}
