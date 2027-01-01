/** A list the agent drew over its box, such as the one `/model` opens. */
export interface AgentMenu {
	title: string;
	rows: { label: string; isOn: boolean }[];
	/** The line of keys under it. */
	keys: string;
	/** The thinking level under Claude's models, which the arrows change. */
	effort: string | null;
}

const ROW = /^\s*([❯›])?\s*\d+\.\s+(.*)$/;
const KEYS = /\b(enter|esc)\b.*\b(cancel|back)\s*$/;
const EFFORT = /\b(\w+) effort\b.*to adjust/i;
const TITLES =
	/^\s*(Select model|Switch model\?|Change effort level\?|Select Model and Effort|Select Reasoning Level.*|Advanced Reasoning|Update Model Permissions)\s*$/;
const MARKS = /\s*(✔|\((?:current|default|recommended)\))/g;

/** The list on the screen now, or null when there is none. */
export function menuOn(screen: string): AgentMenu | null {
	const lines = screen.split("\n");
	const at = lines.findLastIndex((line) => TITLES.test(line));
	const under = lines.slice(at + 1);
	const end = under.findIndex((line) => KEYS.test(line));
	if (at < 0 || end < 0) return null;
	// One that something printed has the agent's box under it.
	const rest = under.slice(end + 1).filter((line) => line.trim());
	if (rest.length > 2) return null;
	const body = under.slice(0, end);
	return {
		title: lines[at]?.trim() ?? "",
		keys: under[end]?.trim() ?? "",
		effort: EFFORT.exec(body.join("\n"))?.[1]?.toLowerCase() ?? null,
		rows: body.flatMap((line) => {
			const [, mark, rest = ""] = ROW.exec(line) ?? [];
			if (!rest) return [];
			// The description comes after a gap, and a mark can stand before it.
			const label = rest
				.replace(MARKS, "")
				.split(/\s{2,}/)[0]
				?.trim();
			return label ? [{ label, isOn: mark !== undefined }] : [];
		}),
	};
}

const CLAUDE_MODE =
	/^\s*(?:⏵⏵|⏸)\s+(manual mode|accept edits|plan mode|auto mode|bypass permissions) on\b/m;
const CLAUDE_MODES: Record<string, string> = {
	"manual mode": "default",
	"accept edits": "acceptEdits",
	"plan mode": "plan",
	"auto mode": "auto",
	"bypass permissions": "bypassPermissions",
};

/** Claude's permission mode, from the line under its box. */
export function claudeModeOn(screen: string): string | null {
	const under = screen.slice(screen.lastIndexOf("\n❯\u00a0"));
	return CLAUDE_MODES[CLAUDE_MODE.exec(under)?.[1] ?? ""] ?? null;
}

const CLAUDE_HEAD = /\b((?:Fable|Opus|Sonnet|Haiku) [\d.]+) with (\w+) effort/;
const CODEX_FOOT = /^\s*(GPT-[\d.]+ \w+) (\w+)(?: \w+)? · /;

/** What the agent says it runs, for a session whose file says nothing yet. */
export function modelOn(
	screen: string,
): { model: string; effort: string } | null {
	const lines = screen.split("\n");
	for (const line of lines.reverse()) {
		const found = CLAUDE_HEAD.exec(line) ?? CODEX_FOOT.exec(line);
		const [, name, effort] = found ?? [];
		if (!name || !effort || effort === "default") continue;
		const id = name.toLowerCase();
		return {
			model: id.startsWith("gpt")
				? id.replace(" ", "-")
				: `claude-${id.replace(/[ .]/g, "-")}`,
			effort: effort.toLowerCase(),
		};
	}
	return null;
}
