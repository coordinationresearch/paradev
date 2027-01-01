let since: number | null = null;

/** Moves the focus for the user with `focus`, as if the user had been there since `at`. */
export function focusSince<T>(at: number, focus: () => T): T {
	since = at;
	try {
		return focus();
	} finally {
		since = null;
	}
}

/** In a focus event: when the user came to what has the focus now. */
export function focusedSince(): number {
	return since ?? performance.now();
}
