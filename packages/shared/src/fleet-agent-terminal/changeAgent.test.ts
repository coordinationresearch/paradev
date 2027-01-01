import { expect, test } from "bun:test";
import { changeAgent } from "./changeAgent";

const LINE = "─".repeat(40);
const UP = "\x1b[A";
const DOWN = "\x1b[B";
const RIGHT = "\x1b[C";
const ESC = "\x1b";
const TAB = "\x1b[Z";

type Client = Parameters<typeof changeAgent>[0]["client"];

/** An agent that draws `state()` and takes keys. */
function terminal(draw: () => string, onKey: (key: string) => void) {
	const keys: string[] = [];
	const client = {
		terminal: {
			snapshot: { query: async () => ({ text: draw() }) },
			writeInput: {
				mutate: async ({ data }: { data: string }) => {
					keys.push(data);
					onKey(data);
				},
			},
			sendWhileRead: {
				mutate: async ({ text }: { text: string }) => {
					onKey(text);
					return { sent: true };
				},
			},
		},
	} as unknown as Client;
	return { client, keys };
}

const base = {
	workspaceId: "w",
	terminalId: "t",
	typed: "",
	said: [],
	isLeft: false,
	wait: async () => {},
};

function claude({ asks = false, modes = ["auto", "manual", "plan"] } = {}) {
	const rows = ["Default (recommended)  Opus 5.6", "Opus 5.6", "Haiku 5.5 ✔"];
	const levels = ["low", "medium", "high", "xhigh", "max"];
	const state = { at: 2, level: 1, mode: 0, screen: "box", saved: "" };
	const box = () =>
		[
			"❯ /model",
			LINE,
			"❯\u00a0",
			LINE,
			`  ⏵⏵ ${modes[state.mode]} mode on (shift+tab to cycle)`,
		].join("\n");
	const draw = () => {
		if (state.screen === "list") {
			return [
				"  Select model",
				...rows.map(
					(row, i) =>
						`  ${i === state.at ? "❯" : " "} ${i + 1}.  ${row}   Fast`,
				),
				`  ◐ ${levels[state.level]} effort (default) ←/→ to adjust`,
				"  ↑/↓ to navigate · s to use this session only · enter to save · esc to cancel",
			].join("\n");
		}
		if (state.screen === "asks") {
			return "  Switch model?\n  ❯ 1. Yes, switch\n    2. No, go back\n  enter to confirm · esc to cancel";
		}
		return box();
	};
	const it = terminal(draw, (key) => {
		if (key === "/model") state.screen = "list";
		else if (key === TAB) state.mode = (state.mode + 1) % modes.length;
		else if (key === UP) state.at--;
		else if (key === DOWN) state.at = (state.at + 1) % rows.length;
		else if (key === RIGHT) state.level++;
		else if (key === ESC) state.screen = "box";
		else if (key === "s") {
			state.screen = asks ? "asks" : "box";
			state.saved = "session";
		} else if (key === "\r") {
			if (state.screen === "list") state.saved = "default";
			state.screen = "box";
		}
	});
	return { ...it, state };
}

const CLAUDE = { agentId: "claude" as const };

test("Claude's model and level change for the session, past its question", async () => {
	const { client, state } = claude({ asks: true });
	const change = { kind: "model", name: "Opus", effort: "high" } as const;
	expect(await changeAgent({ ...base, client, agent: CLAUDE, change })).toBe(
		null,
	);
	expect(state).toMatchObject({
		at: 1,
		level: 2,
		saved: "session",
		screen: "box",
	});
});

test("a model that isn't in the list leaves no list open", async () => {
	const { client, state } = claude();
	const change = { kind: "model", name: "Fable", effort: "high" } as const;
	expect(await changeAgent({ ...base, client, agent: CLAUDE, change })).toBe(
		"missing",
	);
	expect(state).toMatchObject({ saved: "", screen: "box" });
});

test("Claude's mode comes round, and one it wasn't started with is missing", async () => {
	const { client, state } = claude();
	const mode = (id: string) =>
		changeAgent({
			...base,
			client,
			agent: CLAUDE,
			change: { kind: "permission", id },
		});
	expect(await mode("plan")).toBe(null);
	expect(state.mode).toBe(2);
	expect(await mode("bypassPermissions")).toBe("missing");
	expect(state.mode).toBe(2);
});

test("Codex's level never becomes the default", async () => {
	const lists: Record<string, { title: string; rows: string[]; keys: string }> =
		{
			models: {
				title: "Select Model and Effort",
				rows: ["GPT-6.3 Astra", "GPT-6 Luna (current)"],
				keys: "enter select · esc back",
			},
			levels: {
				title: "Select Reasoning Level for GPT-6 Luna",
				rows: ["Low (default)", "High"],
				keys: "enter default · s session · esc back",
			},
		};
	let screen = "box";
	let at = 0;
	let saved = "";
	const { client, keys } = terminal(
		() => {
			const list = lists[screen];
			if (!list) return `› Ask Codex\n${LINE}\n  GPT-6 Luna low · ~/x`;
			return [
				`  ${list.title}`,
				...list.rows.map(
					(row, i) => `${i === at ? "›" : " "} ${i + 1}. ${row}`,
				),
				`  ${list.keys}`,
			].join("\n");
		},
		(key) => {
			if (key === "/model") screen = "models";
			else if (key === DOWN) at++;
			else if (key === "\r" && screen === "models") {
				screen = "levels";
				at = 0;
			} else if (key === "\r" || key === "s") {
				saved = key === "s" ? "session" : "default";
				screen = "box";
			}
		},
	);
	expect(
		await changeAgent({
			...base,
			client,
			agent: { agentId: "codex" },
			change: { kind: "model", name: "GPT-6 Luna", effort: "high" },
		}),
	).toBe(null);
	expect(saved).toBe("session");
	expect(keys).toEqual([DOWN, "\r", DOWN, "s"]);
});
