import { afterAll, afterEach, beforeEach, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { WaitingMessage } from "shared/types/waiting-messages";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
const { act, cleanup, fireEvent, render, waitFor } = await import(
	"@testing-library/react"
);
const { Toaster, toast } = await import("@superset/ui/sonner");
const { HostWorkspacesContext } = await import(
	"renderer/routes/_authenticated/providers/HostWorkspacesProvider"
);
const { messagesOnScreen } = await import("../../../../utils/messagesOnScreen");
const { useWaitingMessagesStore } = await import(
	"../../../../utils/waitingMessages"
);
const { liveTerminals } = await import("../../../../hooks/liveTerminals");
const { useWaitingMessages } = await import("./useWaitingMessages");

const TITLE = "A message you left wasn't sent";
const held: WaitingMessage = {
	terminalId: "t",
	workspaceId: "w",
	hostId: "h",
	sessionId: "s",
	text: "one",
	status: "held",
	why: "refused",
	read: 5,
	rev: 3,
	changedAt: 5,
};
const before = useWaitingMessagesStore.getState();

beforeEach(() => {
	useWaitingMessagesStore.setState({
		messages: { t: held },
		follow: () => () => {},
		// As main does: every window hears of it.
		markNoticed: async (terminalId, rev) => {
			const message = useWaitingMessagesStore.getState().messages[terminalId];
			if (message?.rev !== rev) return;
			useWaitingMessagesStore.setState({
				messages: { [terminalId]: { ...message, isNoticed: true } },
			});
		},
	});
});
afterEach(() => {
	act(() => void toast.dismiss());
	cleanup();
	useWaitingMessagesStore.setState(before, true);
});
afterAll(async () => {
	if (!alreadyRegistered) await GlobalRegistrator.unregister();
});

function Upkeep({ list }: { list: never }) {
	useWaitingMessages([], () => list);
	return null;
}
function app(archivedAt: number | null) {
	const row = { id: "w", name: "Conflict review", archivedAt };
	const list = {
		workspaces: archivedAt === null ? [row] : [],
		archivedWorkspaces: archivedAt === null ? [] : [row],
		findWorkspace: () => row,
	} as never;
	return (
		<HostWorkspacesContext.Provider value={list}>
			<Upkeep list={list} />
			<Toaster />
		</HostWorkspacesContext.Provider>
	);
}

test("archiving the session takes its notice down, and keeps the words", async () => {
	const { findByText, queryByText, rerender } = render(app(null));
	await findByText(TITLE);
	rerender(app(9));
	await waitFor(() => expect(queryByText(TITLE) === null).toBe(true));
	expect(useWaitingMessagesStore.getState().messages.t).toMatchObject({
		text: "one",
		isNoticed: true,
	});
});

test("a notice the user closes doesn't come back with the next window", async () => {
	const first = render(app(null));
	await first.findByText(TITLE);
	fireEvent.click(first.getByLabelText("Close toast"));
	await waitFor(() => expect(first.queryByText(TITLE) === null).toBe(true));
	first.unmount();
	const second = render(app(null));
	await act(() => Bun.sleep(20));
	expect(second.queryByText(TITLE) === null).toBe(true);
});

test("the notice offers Copy only while the terminal is gone", async () => {
	const lists = (at: number, ...ids: string[]) =>
		act(() => void liveTerminals.record("h", new Set(ids), at));
	act(() => liveTerminals.setConnection("h", 1));
	lists(2, "t");
	const { findByText, queryByText } = render(app(null));
	await findByText("Open");
	lists(3, "u");
	await findByText("Copy");
	act(() => liveTerminals.setConnection("h", null));
	await findByText("Copy");
	act(() => liveTerminals.setConnection("h", 4));
	lists(5, "t", "u");
	await findByText("Open");
	lists(6, "u");
	await findByText("Copy");
	messagesOnScreen.add("t");
	lists(7, "t", "u");
	messagesOnScreen.delete("t");
	await waitFor(() => expect(queryByText(TITLE) === null).toBe(true));
});
