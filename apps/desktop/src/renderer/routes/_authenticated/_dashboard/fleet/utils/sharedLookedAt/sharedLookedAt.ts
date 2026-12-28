/** Each window's key: the panes it shows the user, with when it wrote them. */
export const LOOKED_AT_PREFIX = "fleet-looked-at:";
/** A window's set counts this long after it last wrote it. */
export const LOOKED_AT_FRESH_MS = 30_000;
/** A key unwritten this long belongs to a closed window and is removed. */
const LOOKED_AT_DROP_MS = 10 * 60_000;

type KeyStorage = Pick<
	Storage,
	"getItem" | "setItem" | "removeItem" | "key" | "length"
>;

/**
 * Writes this window's panes under its own key and returns the union of
 * every window's set written in the last 30 s, so a window without focus
 * never closes the pane the focused window shows. Storage that throws
 * leaves just this window's set.
 */
export function shareLookedAt({
	storage,
	windowKey,
	own,
	now,
}: {
	storage: KeyStorage;
	windowKey: string;
	own: ReadonlySet<string>;
	now: number;
}): Set<string> {
	const all = new Set(own);
	try {
		storage.setItem(
			LOOKED_AT_PREFIX + windowKey,
			JSON.stringify({ at: now, panes: [...own] }),
		);
		const keys: string[] = [];
		for (let i = 0; i < storage.length; i++) {
			const key = storage.key(i);
			if (key?.startsWith(LOOKED_AT_PREFIX)) keys.push(key);
		}
		for (const key of keys) {
			const entry = parse(storage.getItem(key));
			if (!entry || now - entry.at > LOOKED_AT_DROP_MS) {
				storage.removeItem(key);
				continue;
			}
			if (now - entry.at > LOOKED_AT_FRESH_MS) continue;
			for (const pane of entry.panes) all.add(pane);
		}
	} catch {
		// Private storage or a full quota: this window's own set still holds.
	}
	return all;
}

/** Removes this window's key, when it closes. */
export function forgetLookedAt(storage: KeyStorage, windowKey: string): void {
	try {
		storage.removeItem(LOOKED_AT_PREFIX + windowKey);
	} catch {
		// Nothing to do: the key ages out.
	}
}

function parse(text: string | null): { at: number; panes: string[] } | null {
	if (!text) return null;
	try {
		const value = JSON.parse(text) as { at?: unknown; panes?: unknown };
		if (typeof value.at !== "number" || !Array.isArray(value.panes)) {
			return null;
		}
		return {
			at: value.at,
			panes: value.panes.filter((p): p is string => typeof p === "string"),
		};
	} catch {
		return null;
	}
}
