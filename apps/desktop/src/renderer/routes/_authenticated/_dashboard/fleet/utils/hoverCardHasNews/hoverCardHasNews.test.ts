import { describe, expect, test } from "bun:test";
import type { DashboardSidebarWorkspace } from "../../../components/DashboardSidebar/types";
import { hoverCardHasNews } from "./hoverCardHasNews";

const workspace = {
	hostType: "local-device",
	pullRequest: null,
	taskId: null,
	needsRebase: null,
	previewUrl: null,
} as DashboardSidebarWorkspace;

describe("hoverCardHasNews", () => {
	test("a branch alone opens no card", () => {
		expect(hoverCardHasNews(workspace, null, false)).toBe(false);
		expect(
			hoverCardHasNews(
				workspace,
				{ kind: "stop", at: 0, line: "", asked: "" },
				false,
			),
		).toBe(false);
	});

	test("words, a stopped turn or upstream's own sections do", () => {
		const said = { at: 0, line: "", asked: "" };
		expect(
			hoverCardHasNews(workspace, { ...said, kind: "failed" }, false),
		).toBe(true);
		expect(
			hoverCardHasNews(
				workspace,
				{ ...said, kind: "submit", asked: "go" },
				false,
			),
		).toBe(true);
		expect(
			hoverCardHasNews({ ...workspace, needsRebase: true }, null, false),
		).toBe(true);
	});
});
