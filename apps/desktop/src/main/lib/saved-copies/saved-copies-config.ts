import { readFileSync } from "node:fs";

/**
 * Fleet: whether sessions open on their saved copy. A missing file means on.
 * Null when the file can't be read, since it may be half written.
 */
export function readSavedCopiesOn(path: string): boolean | null {
	try {
		const { enabled } = JSON.parse(readFileSync(path, "utf8")) as {
			enabled?: unknown;
		};
		return typeof enabled === "boolean" ? enabled : null;
	} catch (error) {
		return (error as NodeJS.ErrnoException).code === "ENOENT" ? true : null;
	}
}
