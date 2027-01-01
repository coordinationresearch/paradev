import {
	FLEET_PAGE_STORAGE_CHANNEL,
	type FleetPageStorageCode,
	MAX_PAGE_KEY_LENGTH,
	MAX_PAGE_VALUE_BYTES,
} from "shared/types/fleet-pages";
import { z } from "zod";

export type StorageRequest = { id: number } & (
	| { op: "ready" }
	| { op: "all" }
	/** `json` is null to remove the value. */
	| { op: "save"; key: string; json: string | null }
	/** `key` is the value that wasn't saved, when it has a name. */
	| { op: "refused"; code: FleetPageStorageCode; key?: string }
);

/** Python reads JSON nested about 1,000 deep, and one line it can't read ends `serve`. */
const MAX_DEPTH = 100;

const request = z.object({
	channel: z.literal(FLEET_PAGE_STORAGE_CHANNEL),
	v: z.literal(1),
	id: z.number().int().nonnegative(),
	op: z.enum(["ready", "all", "set", "remove"]),
	key: z.unknown().optional(),
	value: z.unknown().optional(),
});

/** Half a surrogate pair can't be written as UTF-8. */
const isText = (text: string) => !/\p{Surrogate}/u.test(text);

function isSafe(value: unknown, depth = 0): boolean {
	if (typeof value === "string") return isText(value);
	if (!value || typeof value !== "object") return true;
	if (depth >= MAX_DEPTH) return false;
	return Object.entries(value).every(
		([name, inside]) => isText(name) && isSafe(inside, depth + 1),
	);
}

function readValue(
	value: unknown,
): { json: string } | { code: FleetPageStorageCode } {
	let json: string | undefined;
	try {
		json = JSON.stringify(value);
	} catch {}
	if (json === undefined) return { code: "invalid" };
	if (new TextEncoder().encode(json).length > MAX_PAGE_VALUE_BYTES) {
		return { code: "quota_exceeded" };
	}
	return isSafe(JSON.parse(json)) ? { json } : { code: "invalid" };
}

/** What a page asks of its saved values. Null for anything else, which gets no answer. */
export function readStorageRequest(data: unknown): StorageRequest | null {
	const read = request.safeParse(data);
	if (!read.success) return null;
	const { id, op, key, value } = read.data;
	if (op === "ready" || op === "all") return { id, op };
	const isKey =
		typeof key === "string" &&
		key.length > 0 &&
		key.length <= MAX_PAGE_KEY_LENGTH &&
		isText(key);
	if (!isKey) return { id, op: "refused", code: "invalid" };
	if (op === "remove") return { id, op: "save", key, json: null };
	const saved = readValue(value);
	return "code" in saved
		? { id, op: "refused", code: saved.code, key }
		: { id, op: "save", key, json: saved.json };
}
