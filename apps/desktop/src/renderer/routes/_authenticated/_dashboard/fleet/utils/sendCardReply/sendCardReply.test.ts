import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { FleetSaid } from "shared/types/fleet-said";
import { useChatDraftsStore } from "../chatDrafts";
import { useRecentSessionsStore } from "../recentSessions";
import { sendCardReply } from "./sendCardReply";

const SAID: FleetSaid = {
	kind: "stop",
	at: 5,
	line: "Quick: ok?",
	asked: "",
	session: "s-asked",
};
const asked = { terminalId: "agent", agentSessionId: "s-asked" };
const other = { terminalId: "newer", agentSessionId: "s-other" };

function setup({
	shown = SAID,
	said = SAID,
	closed = [],
	agents = [asked],
}: {
	shown?: FleetSaid;
	said?: FleetSaid;
	closed?: string[];
	agents?: { terminalId: string; agentSessionId?: string; endedAt?: number }[];
} = {}) {
	const send = mock(async () => ({}));
	const client = {
		terminal: {
			list: {
				query: async () => ({
					sessions: ["shell", "agent", "newer"].map((terminalId) => ({
						terminalId,
						exited: closed.includes(terminalId),
					})),
				}),
			},
			send: { mutate: send },
		},
		terminalAgents: { listByWorkspace: { query: async () => agents } },
	} as unknown as Parameters<typeof sendCardReply>[0]["client"];
	const reply = sendCardReply({
		workspaceId: "w",
		text: "Yes\n",
		shown,
		readSaid: async () => ({ w: said }),
		client,
	});
	return { send, reply };
}

const recent = () => Object.keys(useRecentSessionsStore.getState().times);

describe("sendCardReply", () => {
	beforeEach(() => {
		useRecentSessionsStore.setState({ times: {} });
		useChatDraftsStore.setState({ drafts: {} });
	});

	test("never goes in with words the user has begun in the chat since", async () => {
		useChatDraftsStore.getState().typed("w", "agent", "No, wait");
		const { send, reply } = setup();
		await expect(reply).rejects.toThrow("haven't sent");
		expect(send).not.toHaveBeenCalled();
	});

	test("types the answer into the agent that asked, and only an agent", async () => {
		const { send, reply } = setup({ agents: [other, asked] });
		await reply;
		expect(send).toHaveBeenCalledWith({
			workspaceId: "w",
			terminalId: "agent",
			text: "Yes",
			submit: true,
			onlyAgent: { sessionId: "s-asked" },
		});
		expect(recent()).toEqual(["w"]);
	});

	test("with an older hook, which names no session, the only agent gets it", async () => {
		const { send, reply } = setup({
			shown: { ...SAID, session: undefined },
			agents: [other],
		});
		await reply;
		expect(send).toHaveBeenCalledTimes(1);
	});

	test.each([
		["it asked something newer", { said: { ...SAID, at: 6 } }, /moved on/],
		["it runs again", { said: { ...SAID, kind: "submit" as const } }, /moved/],
		["only a shell is open", { closed: ["agent"] }, /No agent/],
		["its agent ended", { agents: [{ ...asked, endedAt: 1 }] }, /No agent/],
		["another agent took its place", { agents: [other] }, /closed/],
		[
			"a new agent has no id yet",
			{ agents: [{ terminalId: "newer" }] },
			/closed/,
		],
		[
			"two are open and neither is named",
			{ shown: { ...SAID, session: undefined }, agents: [asked, other] },
			/Several agents/,
		],
	])("sends nothing when %s", async (_, options, message) => {
		const { send, reply } = setup(options);
		await expect(reply).rejects.toThrow(message);
		expect(send).not.toHaveBeenCalled();
		expect(recent()).toEqual([]);
	});
});
