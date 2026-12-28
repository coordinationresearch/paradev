import { afterEach, describe, expect, test } from "bun:test";
import type { DashboardSidebarWorkspace } from "../../../../types";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { cleanup, render } = await import("@testing-library/react");
const { DashboardSidebarWorkspaceHoverCardContent } = await import(
	"./DashboardSidebarWorkspaceHoverCardContent"
);

afterEach(() => {
	cleanup();
	document.body.style.pointerEvents = "";
});
function workspaceWithName(name: string): DashboardSidebarWorkspace {
	return {
		id: "ws-1",
		projectId: null,
		hostId: "host-1",
		hostType: "local-device",
		type: "session",
		hostIsOnline: true,
		accentColor: null,
		name,
		branch: "main",
		pullRequest: null,
		repoUrl: null,
		branchExistsOnRemote: false,
		previewUrl: null,
		needsRebase: null,
		behindCount: null,
		createdAt: new Date("2026-09-01T00:00:00Z"),
		updatedAt: new Date("2026-09-01T00:00:00Z"),
		lastActivityAt: null,
		taskId: null,
		isPinned: false,
		pendingTransaction: null,
		isMine: null,
		creator: null,
		sandboxStatus: null,
	};
}

describe("DashboardSidebarWorkspaceHoverCardContent", () => {
	test("leads with what the agent said and what the user asked, and never repeats the name", () => {
		const { container } = render(
			<DashboardSidebarWorkspaceHoverCardContent
				workspace={{
					...workspaceWithName("Fix the importer"),
					repoUrl: "https://github.com/acme/shop",
				}}
				diffStats={null}
				said={{
					kind: "stop",
					at: Date.now(),
					line: "Quick: land it?",
					asked: "fix the importer crash",
				}}
			/>,
		);
		const text = container.textContent ?? "";
		expect(text).toContain("Quick");
		expect(text).toContain("Land it?");
		expect(text).toContain("fix the importer crash");
		expect(text).toContain("main");
		expect(text).not.toContain("Fix the importer");
		expect(text).not.toContain("No PR");
	});
});
