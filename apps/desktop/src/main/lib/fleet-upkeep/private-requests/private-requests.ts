import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
	pageId,
	publishId,
	revisionNumber,
	workspaceName,
} from "main/lib/fleet-pages/contract";
import type { PageRequest, PrivatePageRequest } from "shared/types/fleet-pages";
import { z } from "zod";

/** Beside `pages/`, never in it: every older build and tool reads that one. */
export const PRIVATE_REQUESTS = "private-page-requests";

const MAX_BYTES = 4096;
/** Two Macs' clocks differ by less; a time further ahead would hold the workspace. */
const MAX_AHEAD_S = 300;
const MAX_TITLE = 120;

const asked = {
	contract: z.literal(1),
	kind: z.literal("private-page"),
	workspace: workspaceName,
	page: pageId,
	at: z.number().positive(),
};
const requestFile = z.union([
	z.strictObject({ ...asked, revision: revisionNumber }),
	z.strictObject({
		...asked,
		publish: publishId,
		title: z
			.string()
			.refine((title) => [...title].length <= MAX_TITLE)
			.optional(),
	}),
]);

function readRequest(path: string): z.infer<typeof requestFile> | null {
	try {
		const stat = lstatSync(path);
		if (!stat.isFile() || stat.size > MAX_BYTES) return null;
		return (
			requestFile.safeParse(JSON.parse(readFileSync(path, "utf8"))).data ?? null
		);
	} catch {
		return null;
	}
}

/** Each valid `private-page-requests/<workspace>.json`; any other file is no request. */
export function readPrivateRequests(
	dir: string,
	nowS: number,
): PrivatePageRequest[] {
	const folder = join(dir, PRIVATE_REQUESTS);
	let names: string[];
	try {
		names = readdirSync(folder);
	} catch {
		return [];
	}
	return names.flatMap((name) => {
		if (name.startsWith(".") || !name.endsWith(".json")) return [];
		const file = readRequest(join(folder, name));
		if (!file || `${file.workspace}.json` !== name) return [];
		if (file.at > nowS + MAX_AHEAD_S) return [];
		const { contract: _, kind: __, workspace: workspaceId, ...request } = file;
		return [{ workspaceId, ...request }];
	});
}

/** One request per workspace, the newest of both kinds; a tie stays private. */
export function newestRequests(
	cloud: readonly PageRequest[],
	privatePages: readonly PrivatePageRequest[],
): PageRequest[] {
	const newest = new Map<string, PageRequest>();
	for (const request of [...privatePages, ...cloud]) {
		const seen = newest.get(request.workspaceId);
		if (!seen || request.at > seen.at) newest.set(request.workspaceId, request);
	}
	return [...newest.values()];
}
