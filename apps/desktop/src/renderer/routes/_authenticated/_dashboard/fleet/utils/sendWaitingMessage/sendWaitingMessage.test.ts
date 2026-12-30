import { expect, test } from "bun:test";
import { TRPCClientError } from "@trpc/client";
import type {
	SendOutcome,
	WaitingMessage,
} from "shared/types/waiting-messages";
import { sendWaitingMessage } from "./sendWaitingMessage";

type Client = Parameters<typeof sendWaitingMessage>[1];
type Main = NonNullable<Parameters<typeof sendWaitingMessage>[2]>;

const waiting: WaitingMessage = {
	terminalId: "t",
	workspaceId: "w",
	hostId: "h",
	sessionId: "s1",
	text: "why so fast? \n",
	status: "waiting",
	read: 5,
	rev: 1,
	changedAt: 1,
};

async function run({
	message = waiting,
	ask = async () => true,
	send = async () => ({ sent: true }),
}: {
	message?: WaitingMessage | null;
	ask?: () => Promise<unknown>;
	send?: () => Promise<unknown>;
} = {}) {
	const sent: unknown[] = [];
	const settled: SendOutcome[] = [];
	const older: boolean[] = [];
	let claims = 0;
	const client = {
		terminal: {
			takesWaitingMessages: { query: ask },
			sendWhileRead: {
				mutate: (input: unknown) => {
					sent.push(input);
					return send();
				},
			},
		},
	} as unknown as Client;
	const main: Pick<Main, "claim" | "settle" | "setOlderMac"> = {
		claim: async () => {
			claims++;
			return message;
		},
		setOlderMac: (_hostId, isOlder) => older.push(isOlder),
		settle: async (_terminalId, rev, outcome) => {
			expect(rev).toBe(1);
			settled.push(outcome);
		},
	};
	await sendWaitingMessage(waiting, client, main as Main);
	return { sent, settled, claims, older };
}

const refusal = (code: string) =>
	TRPCClientError.from({
		error: { message: "no", code: -32000, data: { code } },
	});

test("it goes with what the user read, and is settled as sent", async () => {
	const { sent, settled } = await run();
	expect(sent).toEqual([
		{
			workspaceId: "w",
			terminalId: "t",
			text: "why so fast?",
			sessionId: "s1",
			read: 5,
		},
	]);
	expect(settled).toEqual([{ status: "sent" }]);
});

test.each([
	["that doesn't answer", new Error("offline"), []],
	["on an older version", refusal("NOT_FOUND"), [true]],
])("a Mac %s leaves it unclaimed", async (_, error, isOlder) => {
	const { sent, claims, older } = await run({
		ask: () => Promise.reject(error),
	});
	expect([sent, claims]).toEqual([[], 0]);
	expect(older).toEqual(isOlder);
});

test("another window's claim sends nothing here", async () => {
	const { sent, settled } = await run({ message: null });
	expect([sent, settled]).toEqual([[], []]);
});

test("a copy that may miss the last reply isn't sent", async () => {
	const { sent, settled } = await run({ message: { ...waiting, read: null } });
	expect(sent).toEqual([]);
	expect(settled).toEqual([{ status: "held", why: "unread" }]);
});

test("the Mac's reason is kept", async () => {
	const { settled } = await run({
		send: async () => ({ sent: false, why: "moved-on" }),
	});
	expect(settled[0]).toMatchObject({ status: "held", why: "moved-on" });
});

test("a Mac that lost the call since it was asked leaves it waiting", async () => {
	const { settled } = await run({
		send: () => Promise.reject(refusal("NOT_FOUND")),
	});
	expect(settled).toEqual([{ status: "waiting" }]);
});

test.each([
	["a link that dies", new TRPCClientError("Failed to fetch")],
	["an error on the Mac", refusal("INTERNAL_SERVER_ERROR")],
])("%s as it goes leaves it to the user", async (_, error) => {
	const { settled } = await run({ send: () => Promise.reject(error) });
	expect(settled).toEqual([{ status: "held", why: "in-doubt" }]);
});
