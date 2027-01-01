import { afterEach, beforeEach, expect, test } from "bun:test";
import {
	appendFileSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { claudeProjectDirName } from "@superset/agent-setup/claude-project-links";
import { hostAgentConfigs, terminalAgentBindings } from "../../src/db/schema";
import type { ServerMessage } from "../../src/events";
import { type BasicScenario, createBasicScenario } from "../helpers/scenarios";
import { seedTerminalSession } from "../helpers/seed";

const SESSION = "55555555-6666-4777-8888-999900001111";
const line = (text: string) =>
	`${JSON.stringify({ type: "user", uuid: text, message: { role: "user", content: text } })}\n`;

let scenario: BasicScenario;
let configDir: string;
let file: string;
let terminalId: string;

beforeEach(async () => {
	scenario = await createBasicScenario();
	const { host, workspaceId, repo } = scenario;
	configDir = mkdtempSync(join(tmpdir(), "chat-watch-"));
	const dir = join(configDir, "projects", claudeProjectDirName(repo.repoPath));
	mkdirSync(dir, { recursive: true });
	file = join(dir, `${SESSION}.jsonl`);
	writeFileSync(file, line("first"));
	terminalId = seedTerminalSession(host, { originWorkspaceId: workspaceId }).id;
	host.db
		.insert(hostAgentConfigs)
		.values({
			id: "claude-config",
			presetId: "claude",
			command: "claude",
			promptTransport: "argv",
			label: "Claude",
			displayOrder: 0,
			envJson: JSON.stringify({ CLAUDE_CONFIG_DIR: configDir }),
		})
		.run();
	host.db
		.insert(terminalAgentBindings)
		.values({
			terminalId,
			workspaceId,
			agentId: "claude",
			agentSessionId: SESSION,
			startedAt: 1,
			lastEventAt: 1,
			lastEventType: "Start",
		})
		.run();
});

afterEach(async () => {
	await scenario.dispose();
	rmSync(configDir, { recursive: true, force: true });
});

test("a chat read with watch is told when its agent writes more", async () => {
	const { host, workspaceId } = scenario;
	const written = Promise.withResolvers<ServerMessage>();
	host.eventBus.handleOpen({
		readyState: 1,
		close() {},
		send(data) {
			const message = JSON.parse(data) as ServerMessage;
			if (message.type === "terminal-chat:written") written.resolve(message);
		},
	});
	const chat = await host.trpc.terminalAgents.sessionChat.query({
		workspaceId,
		terminalId,
		request: { kind: "latest" },
		watch: true,
	});
	expect(Object.keys(chat ?? {}).sort()).toEqual(["file", "harness", "page"]);
	appendFileSync(file, line("second"));
	expect(await written.promise).toEqual({
		type: "terminal-chat:written",
		workspaceId,
		terminalId,
	});
});
