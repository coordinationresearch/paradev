import type { SessionSettings } from "./readSessionSettings";

const MILLION = 1_000_000;
const SMALL = 200_000;
/** The first release of each family with a window of a million tokens. */
const MILLION_SINCE: Record<string, number> = {
	fable: 5,
	opus: 4.7,
	sonnet: 5,
	haiku: 5.5,
};
/** What `/model` and `/effort` print, with the names in backticks. */
const PRINTED = "<local-command-stdout>Set ";
const SAYS_SOMETHING =
	/"type":"permission-mode"|"subtype":"compact_boundary"|<local-command-stdout>Set |"type":"assistant"/;
const SET_MODEL =
	/Set model to `?([A-Za-z]+ [\d.]+)[^<]*?(?:with `?(\w+)`? effort)?</;
const SET_EFFORT = /Set effort level to `?(\w+)/;

export function claudeWindow(model: string): number {
	const [, family = "", major = "", minor] =
		/claude-([a-z]+)-(\d+)(?:-(\d{1,2})(?!\d))?/.exec(model) ?? [];
	const version = Number(`${major}.${minor ?? 0}`);
	return model.includes("[1m]") || version >= (MILLION_SINCE[family] ?? 99)
		? MILLION
		: SMALL;
}

/** "Opus 5.6" as the id a message would have. */
const idOf = (name: string) =>
	`claude-${name.toLowerCase().replace(/[ .]/g, "-")}`;

export function claudeSettings(
	newestFirst: Iterable<string>,
	compactsAt: number | null,
): SessionSettings {
	let model: string | null = null;
	let effort: string | null = null;
	let permission: string | null = null;
	let used: number | null = null;
	let at = 0;
	for (const line of newestFirst) {
		if (!SAYS_SOMETHING.test(line)) continue;
		// A tool's output can quote any of these, so the row itself has to be one.
		const row = JSON.parse(line);
		if (row.isSidechain) continue;
		if (row.type === "permission-mode") permission ??= row.permissionMode;
		else if (row.subtype === "compact_boundary") {
			used ??= row.compactMetadata?.postTokens ?? null;
		} else if (row.type === "user") {
			const said = row.message?.content;
			if (typeof said !== "string" || !said.startsWith(PRINTED)) continue;
			const [, name, level] = SET_MODEL.exec(said) ?? [];
			const [, onlyLevel] = SET_EFFORT.exec(said) ?? [];
			if (name || onlyLevel) at ||= Date.parse(row.timestamp);
			if (name) model ??= idOf(name);
			effort ??= level ?? onlyLevel ?? null;
		} else if (row.type === "assistant") {
			const { usage, model: ran } = row.message ?? {};
			if (!usage || !ran?.startsWith("claude-")) continue;
			used ??=
				(usage.input_tokens ?? 0) +
				(usage.cache_creation_input_tokens ?? 0) +
				(usage.cache_read_input_tokens ?? 0);
			model ??= ran;
			effort ??= row.effort ?? null;
			at ||= Date.parse(row.timestamp);
			if (permission !== null) break;
		}
	}
	const window = model === null ? null : claudeWindow(model);
	return {
		model,
		effort: effort?.toLowerCase() ?? null,
		permission,
		at,
		contextUsed: used,
		contextSize: window && Math.min(window, compactsAt ?? window),
	};
}
