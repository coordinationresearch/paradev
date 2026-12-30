import { beforeEach, expect, mock, test } from "bun:test";
import type { useNavigate } from "@tanstack/react-router";
import {
	openNewSession,
	openNewWorkspace,
} from "renderer/hooks/useOpenNewWorkspace/useOpenNewWorkspace";
import { useNewWorkspaceDraftStore } from "renderer/stores/new-workspace-draft";
import { useNewWorkspaceOverlayStore } from "./newWorkspaceOverlay";

const navigate = mock(() => Promise.resolve());
const handoff = {
	machineId: "this-machine",
	navigate: navigate as unknown as ReturnType<typeof useNavigate>,
};
const overlay = () => useNewWorkspaceOverlayStore.getState();

beforeEach(() => {
	navigate.mockClear();
	overlay().setAvailable(false);
	useNewWorkspaceDraftStore.getState().resetDraft();
});

test("over a dashboard screen it opens the overlay and the route stays", () => {
	overlay().setAvailable(true);
	openNewWorkspace(handoff, "project-a", "mac64");
	expect(navigate).not.toHaveBeenCalled();
	expect(overlay().intent).toEqual({
		projectId: "project-a",
		session: false,
		hostId: "mac64",
	});
	expect(useNewWorkspaceDraftStore.getState().selectedProjectId).toBe(
		"project-a",
	);
});

test("a session opens in the overlay too", () => {
	overlay().setAvailable(true);
	openNewSession(handoff);
	expect(navigate).not.toHaveBeenCalled();
	expect(overlay().intent?.session).toBe(true);
});

test("with no dashboard screen to draw over it opens the page", () => {
	openNewWorkspace(handoff, "project-a");
	expect(navigate).toHaveBeenCalledTimes(1);
	expect(overlay().intent).toBeNull();
});

test("leaving the dashboard closes the overlay and keeps the typed prompt", () => {
	overlay().setAvailable(true);
	openNewWorkspace(handoff);
	useNewWorkspaceDraftStore
		.getState()
		.updateDraft({ promptDraft: [{ type: "text", text: "Keep me" }] });
	overlay().setAvailable(false);
	expect(overlay().intent).toBeNull();
	expect(useNewWorkspaceDraftStore.getState().promptDraft).toEqual([
		{ type: "text", text: "Keep me" },
	]);
});

test("a saved host leaves the intent and the overlay stays open", () => {
	overlay().setAvailable(true);
	openNewWorkspace(handoff, "project-a", "mac64");
	overlay().clearHost();
	expect(overlay().intent).toEqual({
		projectId: "project-a",
		session: false,
		hostId: null,
	});
});

test("a send in flight holds the overlay open until it lands", () => {
	overlay().setAvailable(true);
	openNewWorkspace(handoff);
	overlay().setSending(true);
	overlay().dismiss();
	expect(overlay().intent).not.toBeNull();
	overlay().close();
	expect(overlay().intent).toBeNull();
	overlay().setSending(false);
	openNewWorkspace(handoff);
	overlay().dismiss();
	expect(overlay().intent).toBeNull();
});

test("a send can tell its overlay from a later one", () => {
	overlay().setAvailable(true);
	openNewWorkspace(handoff);
	const { opening } = overlay();
	openNewWorkspace(handoff, "project-a");
	overlay().clearHost();
	expect(overlay().opening).toBe(opening);
	overlay().setAvailable(false);
	overlay().setAvailable(true);
	openNewWorkspace(handoff);
	expect(overlay().opening).not.toBe(opening);
});

test("⌘ on the press that sends opens the new workspace, and only that one", () => {
	overlay().setAvailable(true);
	openNewWorkspace(handoff);
	expect(overlay().opensNew).toBe(false);
	overlay().notePress(true);
	expect(overlay().opensNew).toBe(true);
	overlay().notePress(false);
	expect(overlay().opensNew).toBe(false);
	overlay().notePress(true);
	overlay().setSending(true);
	overlay().notePress(false);
	overlay().close();
	expect(overlay().opensNew).toBe(true);
	overlay().setSending(false);
	openNewWorkspace(handoff);
	expect(overlay().opensNew).toBe(false);
});

test("Escape after a ⌘Return that didn't send gives the terminal its keyboard back", () => {
	overlay().setAvailable(true);
	openNewWorkspace(handoff);
	overlay().notePress(true);
	overlay().dismiss();
	expect(overlay().opensNew).toBe(false);
});
