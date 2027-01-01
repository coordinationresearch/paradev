import { describe, expect, test } from "bun:test";
import { opensMenu, sendFromChat } from "./sendFromChat";

const LINE = "─".repeat(40);
const BOX = ["", LINE, "❯\u00a0", LINE, "  auto mode on"].join("\n");
const TYPED = BOX.replace("❯\u00a0", "❯\u00a0half a thought");
const MENU = ["❯ /model", LINE, " ❯ 1. Opus", "   2. Sonnet"].join("\n");

function terminal(text: string, answer: object = { sent: true }) {
	const sent: { text: string; read: unknown }[] = [];
	const client = {
		terminal: {
			snapshot: { query: async () => ({ text }) },
			sendWhileRead: {
				mutate: async (message: { text: string; read: unknown }) => {
					sent.push(message);
					return answer;
				},
			},
		},
	} as unknown as Parameters<typeof sendFromChat>[0]["client"];
	const target = { client, workspaceId: "w", terminalId: "t" };
	const send = (typed = "", said: string[] = [], isLeft = false) =>
		sendFromChat({
			...target,
			agent: { agentId: "claude", agentSessionId: "s" },
			text: "Hello",
			typed,
			said,
			isLeft,
		});
	return { send, sent, target };
}

describe("sendFromChat", () => {
	test("sends into the box, even under an agent's own suggestion", async () => {
		const { send, sent } = terminal(TYPED);
		expect(await send()).toBeNull();
		expect(sent).toMatchObject([{ text: "Hello", read: "live" }]);
	});

	test("types nothing over a menu, or behind words the user typed there", async () => {
		const menu = terminal(MENU);
		expect(await menu.send()).toBe("menu");
		const draft = terminal(TYPED);
		expect(await draft.send("half a thought")).toBe("draft");
		expect([...menu.sent, ...draft.sent]).toEqual([]);
	});

	test("types nothing behind the user's last message, given back to the box", async () => {
		const { send, sent } = terminal(TYPED);
		expect(await send("", ["Earlier", "half a thought"])).toBe("draft");
		const paste = terminal(TYPED.replace("half a thought", "[Pasted text #5]"));
		expect(await paste.send()).toBe("draft");
		expect([...sent, ...paste.sent]).toEqual([]);
	});

	test("types nothing behind words that stopping Claude left there", async () => {
		const { send, sent } = terminal(TYPED);
		expect(await send("", [], true)).toBe("in-doubt");
		expect(sent).toEqual([]);
		expect(await terminal(BOX).send("", [], true)).toBeNull();
	});

	test("says when the agent asks something", async () => {
		const { send } = terminal(BOX, { sent: false, why: "asking" });
		expect(await send()).toBe("asking");
	});

	test("says when an error can hide that the terminal took it", async () => {
		const { target } = terminal(BOX);
		const steps: string[] = [];
		const cut = async (at: "snapshot" | "send") => {
			const { snapshot, sendWhileRead } = target.client.terminal;
			const fails = async () => {
				throw new Error(at);
			};
			const client = {
				terminal: {
					snapshot: at === "snapshot" ? { query: fails } : snapshot,
					sendWhileRead: at === "send" ? { mutate: fails } : sendWhileRead,
				},
			} as unknown as typeof target.client;
			await sendFromChat({
				...target,
				client,
				agent: { agentId: "claude" },
				text: "Hello",
				typed: "",
				said: [],
				isLeft: false,
				onHandOver: () => steps.push(at),
			}).catch(() => {});
		};
		await cut("snapshot");
		await cut("send");
		expect(steps).toEqual(["send"]);
	});

	test("knows a command that opened a menu", async () => {
		const at = (text: string) =>
			opensMenu({ ...terminal(text).target, agentId: "claude" });
		expect(await at(MENU)).toBe(true);
		expect(await at(BOX)).toBe(false);
	});
});
