import type { FleetPageStorageCode } from "shared/types/fleet-pages";
import { z } from "zod";

export const pageId = z.string().regex(/^fp-[0-9a-f]{32}$/);
export const publishId = z.string().regex(/^pub-[0-9a-f]{32}$/);
export const revisionNumber = z.number().int().min(1).max(99_999_999);
export const workspaceName = z
	.string()
	.regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/);

export const pageSettings = z.object({
	enabled: z.literal(true),
	instance: z
		.string()
		.regex(/^[a-z0-9][a-z0-9-]{0,31}$/)
		.default("live"),
});
export type PageSettings = z.infer<typeof pageSettings>;

const pageTitle = z.string().max(300);
const summary = z.object({
	page: pageId,
	binding: z.string(),
	title: pageTitle,
	latest: revisionNumber.nullable(),
	updated_at: z.string().nullable(),
});

export const readinessAnswer = z.object({
	service: z.object({
		role: z.string(),
		enabled: z.boolean(),
		confirmed_at: z.string().nullable(),
		age: z.number().nonnegative().nullable(),
		copy: z
			.object({ code: z.string().nullable(), pages: z.array(z.string()) })
			.optional()
			.catch(undefined),
	}),
});
export const listAnswer = z.object({ pages: z.array(summary) });
export const historyAnswer = z.object({
	page: summary,
	revisions: z.array(
		z.object({
			revision: revisionNumber,
			publish: publishId,
			title: pageTitle,
			committed_at: z.string(),
			binding: z.string().optional(),
		}),
	),
	queued: z.array(
		z.object({
			publish: publishId,
			title: pageTitle,
			queued_at: z.string(),
			binding: z.string().optional(),
		}),
	),
});
const openAnswer = z.object({
	view: z.object({
		page: pageId,
		revision: revisionNumber.nullable(),
		publish: publishId,
		state: z.enum(["queued", "committed"]),
		url: z.string(),
		scripts: z.boolean().optional(),
	}),
});

const savedValue = z.object({
	key: z.string(),
	value: z.unknown().optional(),
	at: z.union([z.string(), z.number()]),
});
export const stateAnswer = z.object({
	writable: z.boolean(),
	waiting: z.boolean(),
	values: z.array(savedValue),
	unsent: z.number().int().nonnegative(),
});
export const stateSendAnswer = z.object({
	delivered: z.boolean().optional(),
	saved: z.boolean().optional(),
});

const STORAGE_CODES: Record<string, FleetPageStorageCode> = {
	quota_exceeded: "quota_exceeded",
	rate_limited: "rate_limited",
	invalid: "invalid",
	revoked: "revoked",
	busy: "rate_limited",
};
/** A `serve` that has no such op says `bad-request`: nothing can be saved there. */
export const storageCode = (code: string): FleetPageStorageCode =>
	STORAGE_CODES[code] ?? "unavailable";

const envelope = z.discriminatedUnion("ok", [
	z.looseObject({ contract: z.literal(1), ok: z.literal(true) }),
	z.object({
		contract: z.literal(1),
		ok: z.literal(false),
		error: z.object({ code: z.string().regex(/^[a-z][a-z_-]{0,31}$/) }),
	}),
]);

export type ServiceAnswer =
	| { ok: true; body: unknown }
	| { ok: false; code: string };

/** The service's words can name a file, so only the code goes on. */
export function readAnswer(text: string): ServiceAnswer {
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		return { ok: false, code: "internal" };
	}
	return toAnswer(json);
}

function toAnswer(json: unknown): ServiceAnswer {
	const read = envelope.safeParse(json);
	if (!read.success) return { ok: false, code: "internal" };
	return read.data.ok
		? { ok: true, body: read.data }
		: { ok: false, code: read.data.error.code };
}

const hello = z.object({
	contract: z.literal(1),
	ok: z.literal(true),
	serve: z.literal(1),
});
const refusal = z.object({ ok: z.literal(false) });

/** What `serve` says first. A refusal may pass; another version won't. */
export function readHello(line: string): "ready" | "unsupported" | "died" {
	let json: unknown;
	try {
		json = JSON.parse(line);
	} catch {
		return "unsupported";
	}
	if (hello.safeParse(json).success) return "ready";
	return refusal.safeParse(json).success ? "died" : "unsupported";
}

const servedId = z.object({ id: z.number().int() });

/** One line of `serve`, or null when it isn't an answer to anything. */
export function readServed(
	line: string,
): { id: number; answer: ServiceAnswer } | null {
	let json: unknown;
	try {
		json = JSON.parse(line);
	} catch {
		return null;
	}
	const read = servedId.safeParse(json);
	return read.success ? { id: read.data.id, answer: toAnswer(json) } : null;
}

/** What `release` takes. */
export const servedView = z.object({ view_id: z.string().min(1).max(128) });

const ADDRESS =
	/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}\/(versions\/[1-9][0-9]{0,7}|publishes\/pub-[0-9a-f]{32})\/~[A-Za-z0-9_-]{1,128}\//;

/** The page and version an address belongs to, or null for any other address. */
export function pageAddress(
	url: string,
): { prefix: string; version: string } | null {
	const match = ADDRESS.exec(url);
	return match?.[1] ? { prefix: match[0], version: match[1] } : null;
}

export type PageTarget = { page: string } & (
	| { revision: number }
	| { publish: string }
);

/** The view in a receipt, or null when it isn't the one that was asked for. */
export function readView(body: unknown, asked: PageTarget) {
	const read = openAnswer.safeParse(body);
	if (!read.success) return null;
	const { view } = read.data;
	if (view.page !== asked.page) return null;
	if ("revision" in asked && view.revision !== asked.revision) return null;
	if ("publish" in asked && view.publish !== asked.publish) return null;
	if ((view.state === "committed") !== (view.revision !== null)) return null;
	const address = pageAddress(view.url);
	const version =
		view.revision === null
			? `publishes/${view.publish}`
			: `versions/${view.revision}`;
	if (address?.prefix !== view.url || address.version !== version) return null;
	return {
		url: view.url,
		revision: view.revision,
		publish: view.publish,
		scripts: view.scripts === true,
	};
}
