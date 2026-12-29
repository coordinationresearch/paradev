import { expect, test } from "bun:test";
import { useInlineWorkspacePortsStore } from "./inline-workspace-ports";

test("ports start in the top bar, not on the sidebar's rows", () => {
	expect(useInlineWorkspacePortsStore.getInitialState().mode).toBe("topbar");
});
