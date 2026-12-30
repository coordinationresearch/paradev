// Fleet: the direct links' switch and the file that shows which path is in use.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export interface DirectConfig {
	enabled: boolean;
	/** Host ids that stay on the relay. */
	except: string[];
}

const OFF: DirectConfig = { enabled: false, except: [] };

/** Missing or unreadable means off. */
export function readDirectConfig(path: string): DirectConfig {
	try {
		const data = JSON.parse(readFileSync(path, "utf8")) as {
			enabled?: unknown;
			except?: unknown;
		};
		if (data?.enabled !== true) return OFF;
		return {
			enabled: true,
			except: Array.isArray(data.except)
				? data.except.filter((id): id is string => typeof id === "string")
				: [],
		};
	} catch {
		return OFF;
	}
}

export function writeDirectState(path: string, state: unknown): void {
	try {
		mkdirSync(dirname(path), { recursive: true });
		const draft = `${path}.${process.pid}.tmp`;
		writeFileSync(draft, `${JSON.stringify(state, null, 2)}\n`);
		renameSync(draft, path);
	} catch {
		// Only a view of what's happening: the links don't depend on it.
	}
}
