/**
 * The numbers the fork's tab rules use. Fleet keeps them in `tidy.py` and
 * writes them to `~/.config/fleet/paradev/rules.json`, so changing one needs
 * no fork build. Times are in milliseconds here, seconds in the file.
 */
export interface TidyRules {
	/** Two readings at least this far apart must both miss a pane. */
	deadGraceMs: number;
	/** Readings this soon after a host's connection opens don't close panes. */
	hostSettleMs: number;
	/** How often each host's live list is read again. */
	rereadMs: number;
	/** How long the front-tab decision waits after a workspace opens. */
	openWindowMs: number;
	/** A shell's title at its prompt. */
	promptTitle: RegExp;
	/** The title of the tab the workspace's setup runs in. */
	setupTab: string;
}

export const RULES_VERSION = 1;

export const DEFAULT_TIDY_RULES: TidyRules = {
	deadGraceMs: 90_000,
	hostSettleMs: 300_000,
	rereadMs: 60_000,
	openWindowMs: 5_000,
	promptTitle: /^[\w.-]+@[\w.-]+:[~/]/,
	setupTab: "Workspace Setup",
};

const seconds = (value: unknown, fallback: number): number =>
	typeof value === "number" && Number.isFinite(value) && value > 0
		? value * 1000
		: fallback;

function pattern(value: unknown, fallback: RegExp): RegExp {
	if (typeof value !== "string" || value === "") return fallback;
	try {
		return new RegExp(value);
	} catch {
		return fallback;
	}
}

/**
 * `rules.json` as read, or the built-in values when it is missing, isn't an
 * object or has another version. A field that is missing or the wrong type
 * keeps its built-in value.
 */
export function parseTidyRules(value: unknown): TidyRules {
	if (typeof value !== "object" || value === null) return DEFAULT_TIDY_RULES;
	const file = value as Record<string, unknown>;
	if (file.version !== RULES_VERSION) return DEFAULT_TIDY_RULES;
	const d = DEFAULT_TIDY_RULES;
	return {
		deadGraceMs: seconds(file.dead_grace, d.deadGraceMs),
		hostSettleMs: seconds(file.host_settle, d.hostSettleMs),
		rereadMs: seconds(file.reread, d.rereadMs),
		openWindowMs: seconds(file.open_window, d.openWindowMs),
		promptTitle: pattern(file.prompt_title, d.promptTitle),
		setupTab:
			typeof file.setup_tab === "string" && file.setup_tab !== ""
				? file.setup_tab
				: d.setupTab,
	};
}

let current = DEFAULT_TIDY_RULES;

/** The rules from the newest `rules.json` this window has heard of. */
export function tidyRules(): TidyRules {
	return current;
}

export function setTidyRules(rules: TidyRules): void {
	current = rules;
}
