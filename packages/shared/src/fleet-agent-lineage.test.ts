import { describe, expect, test } from "bun:test";
import {
	decodeStartedBy,
	encodeStartedBy,
	type StartedBy,
} from "./fleet-agent-lineage";

const parent: StartedBy = {
	hostId: "host-1",
	workspaceId: "workspace-1",
	terminalId: "terminal-1",
	agentId: "claude",
	launchId: "4200-1790000000",
	agentSessionId: "séance 1",
	chatSessionId: "chat-1",
};

describe("the started-by header", () => {
	test("survives encode and decode as plain ASCII", () => {
		const raw = encodeStartedBy(parent);
		expect(raw).toMatch(/^[\x21-\x7e]+$/);
		expect(decodeStartedBy(raw)).toEqual(parent);
	});

	test("drops fields it does not know", () => {
		const raw = encodeURIComponent(
			JSON.stringify({ ...parent, prompt: "secret" }),
		);
		expect(decodeStartedBy(raw)).toEqual(parent);
	});

	test.each([
		["nothing", undefined],
		["bad URI encoding", "%"],
		["not JSON", "hello"],
		["not an object", "null"],
		[
			"a missing terminal",
			encodeURIComponent('{"hostId":"a","workspaceId":"b"}'),
		],
		[
			"an id that is not a string",
			encodeStartedBy({ ...parent, launchId: 7 as never }),
		],
		["an empty id", encodeStartedBy({ ...parent, hostId: "" })],
		[
			"an id over 128 characters",
			encodeStartedBy({ ...parent, agentId: "a".repeat(129) }),
		],
		[
			"a value over 1 KB",
			encodeURIComponent(JSON.stringify({ ...parent, pad: "a".repeat(1024) })),
		],
	])("%s decodes to nothing", (_name, raw) => {
		expect(decodeStartedBy(raw)).toBeUndefined();
	});
});
