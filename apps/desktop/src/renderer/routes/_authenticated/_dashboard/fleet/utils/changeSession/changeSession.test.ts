import { describe, expect, test } from "bun:test";
import { changeSession } from "./changeSession";

const request = {
	workspaceId: "w",
	terminalId: "t",
	agent: { agentId: "claude" as const },
	typed: "",
	said: [],
	isLeft: false,
	change: { kind: "permission" as const, id: "plan" },
};

function hostThat(mutate: () => Promise<null>) {
	return {
		terminalAgents: { changeSessionSettings: { mutate } },
	} as unknown as Parameters<typeof changeSession>[0];
}

describe("changeSession", () => {
	test("changes from here when the host has no such call", async () => {
		const host = hostThat(async () => {
			throw new Error(
				'No procedure found on path "terminalAgents.changeSessionSettings"',
			);
		});
		expect(await changeSession(host, request, async () => "menu")).toBe("menu");
	});

	test("does not try again after a change that failed on the host", async () => {
		const host = hostThat(async () => {
			throw new Error("The terminal is gone");
		});
		let tries = 0;
		const here = async () => {
			tries++;
			return null;
		};
		await expect(changeSession(host, request, here)).rejects.toThrow("gone");
		expect(tries).toBe(0);
	});
});
