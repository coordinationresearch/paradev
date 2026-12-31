import { agentBox } from "./agentBox";
import { type AgentMenu, claudeModeOn, menuOn } from "./screens";
import { sendFromChat, type Unsent } from "./sendFromChat";
import type { TerminalClient } from "./types";

export type AgentChange =
	| { kind: "model"; name: string; effort: string }
	| { kind: "permission"; id: string; row?: string };

/** Why the agent is still as it was. "missing" is a choice its own list doesn't have. */
export type Unchanged = Unsent | "missing";

const UP = "\x1b[A";
const DOWN = "\x1b[B";
const RIGHT = "\x1b[C";
const LEFT = "\x1b[D";
const RETURN = "\r";
const ESC = "\x1b";
const SHIFT_TAB = "\x1b[Z";

const LOOK_MS = 120;
/** An agent on a busy Mac can take a while to draw its list. */
const LOOKS = 40;
/** This many in a row show the box, and no question comes. */
const CALM_LOOKS = 4;
/** Claude has five modes, and one more press shows it is round. */
const MODES = 6;
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];
/** Codex's names for its thinking levels. The last ones are in a second list. */
const CODEX_EFFORTS: Record<string, string> = {
	low: "Low",
	medium: "Medium",
	high: "High",
	xhigh: "Extra high",
	max: "Max",
};
const CODEX_MORE = "More reasoning…";

class Stuck extends Error {
	constructor(readonly why: Unchanged) {
		super(why);
	}
}

/**
 * Changes the agent through its own lists, as the user would in the terminal, for
 * this session alone: a typed "/model opus" would also be the default of
 * every new one. Each key goes only after the screen shows what it acts on.
 * Null means it changed. The caller holds the terminal's keys.
 */
export async function changeAgent({
	client,
	workspaceId,
	terminalId,
	agent,
	change,
	wait = (ms) => new Promise((done) => setTimeout(done, ms)),
	...box
}: {
	client: TerminalClient;
	workspaceId: string;
	terminalId: string;
	agent: { agentId: "claude" | "codex"; agentSessionId?: string };
	/** What stands in the way of a command, as for a message the user sends. */
	typed: string;
	said: readonly string[];
	isLeft: boolean;
	change: AgentChange;
	wait?: (ms: number) => Promise<unknown>;
}): Promise<Unchanged | null> {
	const target = { workspaceId, terminalId };
	const press = (data: string) =>
		client.terminal.writeInput.mutate({ ...target, data });
	const look = async () => (await client.terminal.snapshot.query(target)).text;
	const boxOn = (screen: string) => agentBox(agent.agentId, screen.split("\n"));

	/** What `find` sees on the screen once it is there. */
	async function until<T>(find: (screen: string) => T | null): Promise<T> {
		for (let looks = 0; looks < LOOKS; looks++) {
			const found = find(await look());
			if (found !== null) return found;
			await wait(LOOK_MS);
		}
		throw new Stuck("failed");
	}
	const untilMenu = (title: RegExp) =>
		until((screen) => {
			const menu = menuOn(screen);
			return menu && title.test(menu.title) ? menu : null;
		});

	async function open(command: string, title: RegExp): Promise<AgentMenu> {
		const unsent = await sendFromChat({
			...target,
			...box,
			client,
			agent,
			text: command,
		});
		if (unsent) throw new Stuck(unsent);
		return untilMenu(title);
	}

	/** Moves to a row, one press at a time, as the list can be longer than it shows. */
	async function moveTo(menu: AgentMenu, label: RegExp): Promise<AgentMenu> {
		const title = menu.title;
		let now = menu;
		for (let presses = 0; presses < 20; presses++) {
			const on = now.rows.findIndex(({ isOn }) => isOn);
			const to = now.rows.findIndex((row) => label.test(row.label));
			if (on >= 0 && on === to) return now;
			const before = now.rows[on]?.label;
			await press(to >= 0 && to < on ? UP : DOWN);
			now = await until((screen) => {
				const next = menuOn(screen);
				if (next?.title !== title) return null;
				const label = next.rows.find(({ isOn }) => isOn)?.label;
				return label !== undefined && label !== before ? next : null;
			});
		}
		throw new Stuck("missing");
	}

	/**
	 * Back at the box, past a question whether to do it. The box can show for a
	 * moment before the question does.
	 */
	async function settle(question: (screen: string) => boolean) {
		let calm = 0;
		await until((screen) => {
			if (question(screen)) return true;
			calm = !menuOn(screen) && boxOn(screen) ? calm + 1 : 0;
			return calm === CALM_LOOKS || null;
		});
		if (calm === CALM_LOOKS) return;
		await press(RETURN);
		await until((screen) =>
			!question(screen) && !menuOn(screen) && boxOn(screen) ? true : null,
		);
	}

	async function changeClaudeModel(name: string, effort: string) {
		const list = await open("/model", /^Select model$/);
		let now = await moveTo(list, claudeRow(name));
		for (let presses = 0; now.effort !== effort; presses++) {
			const from = EFFORTS.indexOf(now.effort ?? "");
			const to = EFFORTS.indexOf(effort);
			if (from < 0 || to < 0 || presses > EFFORTS.length) {
				throw new Stuck("missing");
			}
			const before = now.effort;
			await press(to > from ? RIGHT : LEFT);
			now = await until((screen) => {
				const next = menuOn(screen);
				return next && next.effort !== before ? next : null;
			});
		}
		await keepForSession(now);
	}

	async function changeCodexModel(name: string, effort: string) {
		const models = await open("/model", /^Select Model and Effort$/);
		await moveTo(models, exactly(name));
		await press(RETURN);
		const levels = await untilMenu(/^Select Reasoning Level/);
		const level = CODEX_EFFORTS[effort];
		if (!level) throw new Stuck("missing");
		if (levels.rows.some((row) => row.label === level)) {
			await keepForSession(await moveTo(levels, exactly(level)));
			return;
		}
		await moveTo(levels, exactly(CODEX_MORE));
		await press(RETURN);
		const more = await untilMenu(/^Advanced Reasoning$/);
		await keepForSession(await moveTo(more, exactly(level)));
	}

	/** Return would make it the user's default, unless the line of keys says otherwise. */
	async function keepForSession({ keys }: AgentMenu) {
		if (/\bs (to use this )?session\b/.test(keys)) await press("s");
		else if (/\benter (to use this )?session\b/.test(keys)) await press(RETURN);
		else throw new Stuck("failed");
		await settle((screen) => {
			const menu = menuOn(screen);
			return (
				menu !== null &&
				/\?$/.test(menu.title) &&
				menu.rows.some(({ label, isOn }) => isOn && label.startsWith("Yes"))
			);
		});
	}

	async function changeClaudeMode(id: string) {
		const start = await until(claudeModeOn);
		let now = start;
		for (let presses = 0; now !== id; presses++) {
			if (presses === MODES || (presses > 0 && now === start)) {
				throw new Stuck("missing");
			}
			await press(SHIFT_TAB);
			const before = now;
			now = await until((screen) => {
				const mode = claudeModeOn(screen);
				return mode === before ? null : mode;
			});
		}
	}

	async function changeCodexPermission(row: string) {
		const list = await open("/permissions", /^Update Model Permissions$/);
		await moveTo(list, exactly(row));
		await press(RETURN);
		await settle((screen) => /›\s*1\.\s*Yes, continue anyway/.test(screen));
	}

	if (!boxOn(await look())) return "menu";
	try {
		if (change.kind === "model") {
			const set =
				agent.agentId === "claude" ? changeClaudeModel : changeCodexModel;
			await set(change.name, change.effort);
		} else if (change.row) await changeCodexPermission(change.row);
		else await changeClaudeMode(change.id);
		return null;
	} catch (error) {
		// A list left open would take the next message as a pick.
		for (let tries = 0; tries < 3; tries++) {
			const screen = await look().catch(() => null);
			if (screen === null || !menuOn(screen)) break;
			await press(ESC).catch(() => null);
			await wait(LOOK_MS * 3);
		}
		if (error instanceof Stuck) return error.why;
		throw error;
	}
}

const escaped = (words: string) => words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const exactly = (words: string) => new RegExp(`^${escaped(words)}$`);
/** Claude's rows have the release after the name. An older model's name has its own. */
const claudeRow = (name: string) =>
	/\d/.test(name) ? exactly(name) : new RegExp(`^${escaped(name)} \\d`);
