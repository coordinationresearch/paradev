import { expect, test } from "bun:test";
import { TRPCClientError } from "@trpc/client";
import { sendOrWait } from "./sendOrWait";

const LINE = "─".repeat(40);
const box = (text = "") => [LINE, `❯\u00a0${text}`, LINE];
const cutOff = () => new TRPCClientError("Failed to fetch");
const never = () => new Promise<never>(() => {});

function chat({
	snapshot = async () => ({ text: box().join("\n") }),
	send = async () => ({ sent: true }),
	isOpen = false,
	added = "queued",
	hasTurn = true,
	rows = box(),
	typed = "",
	look = 1_000,
}: {
	snapshot?: () => Promise<unknown>;
	send?: () => Promise<unknown>;
	isOpen?: boolean;
	added?: "queued" | "behind" | "refused";
	hasTurn?: boolean;
	rows?: string[] | null;
	typed?: string;
	look?: number;
}) {
	const calls: string[] = [];
	const noted = (name: string, call: () => Promise<unknown>) => () => {
		calls.push(name);
		return call();
	};
	const client = {
		terminal: {
			snapshot: { query: noted("look", snapshot) },
			sendWhileRead: { mutate: noted("send", send) },
		},
	} as unknown as Parameters<typeof sendOrWait>[0]["client"];
	const result = sendOrWait({
		client,
		queue: {
			isOpen,
			hostName: "Studio32",
			add: async (text, sessionId) => {
				calls.push(`queue ${text} for ${sessionId}`);
				return added;
			},
			takeTurn: async () => {
				calls.push("turn");
				return hasTurn ? () => calls.push("end") : null;
			},
		},
		rows: () => rows,
		limits: { look, send: 5 },
		workspaceId: "w",
		terminalId: "t",
		agent: { agentId: "claude", agentSessionId: "s" },
		text: "Hi",
		typed,
		said: [],
		isLeft: false,
	});
	return { result, calls };
}
const fails = async () => {
	throw cutOff();
};

test("it goes at once when its Mac answers", async () => {
	const { result, calls } = chat({});
	expect(await result).toEqual({ status: "sent" });
	expect(calls).toEqual(["turn", "look", "send", "end"]);
});

test("it waits when its Mac stops answering before it goes", async () => {
	const { result, calls } = chat({ snapshot: fails });
	expect(await result).toMatchObject({ status: "waits" });
	expect(calls).toEqual(["turn", "look", "queue Hi for s", "end"]);
});

test("it waits when its Mac never answers", async () => {
	const { result } = chat({ snapshot: never, look: 5 });
	expect(await result).toMatchObject({ status: "waits" });
});

test("one the terminal may have never waits, so it can't go twice", async () => {
	for (const send of [fails, never]) {
		const { result, calls } = chat({ send });
		expect(await result).toMatchObject({ status: "unsent", why: "in-doubt" });
		expect(calls).toEqual(["turn", "look", "send", "end"]);
	}
});

test("an answer from before this Mac slept sends nothing", async () => {
	const late = async () => {
		const until = Date.now() + 4;
		while (Date.now() < until);
		return { text: box().join("\n") };
	};
	const { result, calls } = chat({ snapshot: late, look: 1 });
	expect(await result).toMatchObject({ status: "waits" });
	expect(calls).not.toContain("send");
});

test("a Mac known to be away isn't asked first", async () => {
	const { result, calls } = chat({ isOpen: true });
	expect(await result).toEqual({ status: "waits" });
	expect(calls).toEqual(["queue Hi for s"]);
});

test("it never goes ahead of a message that waits", async () => {
	const { result, calls } = chat({ hasTurn: false });
	expect(await result).toEqual({ status: "unsent", why: "behind" });
	expect(calls).toEqual(["turn"]);
});

test("it says why it can't wait", async () => {
	const why = async (options: Parameters<typeof chat>[0]) =>
		await chat({ snapshot: fails, ...options }).result;
	expect(await why({ added: "behind" })).toMatchObject({ why: "behind" });
	expect(await why({ added: "refused" })).toMatchObject({ why: "away" });
	expect(await why({ rows: null })).toMatchObject({ why: "away" });
});

test("words that stand in the agent's box keep it out of the queue", async () => {
	for (const options of [
		{ rows: box("[Pasted text #5]") },
		{ rows: box("ha"), typed: "ha" },
	]) {
		const { result, calls } = chat({ snapshot: fails, ...options });
		expect(await result).toMatchObject({ status: "unsent", why: "draft" });
		expect(calls).toEqual(["turn", "look", "end"]);
	}
});

test("an error from the Mac itself isn't a Mac that's away", async () => {
	const { result, calls } = chat({
		snapshot: async () => {
			throw new Error("no");
		},
	});
	expect(await result).toMatchObject({ status: "unsent", why: "failed" });
	expect(calls).toEqual(["turn", "look", "end"]);
});
