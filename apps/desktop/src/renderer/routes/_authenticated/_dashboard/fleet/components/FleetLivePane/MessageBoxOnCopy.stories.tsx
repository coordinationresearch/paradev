import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@superset/ui/button";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { getDefaultTerminalAppearance } from "renderer/lib/terminal/appearance";
import { savedCopies } from "renderer/lib/terminal/saved-copies-files";
import { terminalRuntimeRegistry as registry } from "renderer/lib/terminal/terminal-runtime-registry";
import { expect, waitFor, within } from "storybook/test";
import { useWaitingMessagesStore } from "../../utils/waitingMessages";
import { SavedCopyLabel } from "../SavedCopyLabel";
import { PaneMessageBox } from "./components/PaneMessageBox";
import { useMessageBox } from "./useMessageBox";

const ID = "story-copy";
const SESSION = "s1";
const SAVED_AT = Date.now() - 21 * 60 * 60 * 1000;
const SCREEN = [
	"> how does each agent do on finding people?",
	"",
	"\x1b[1m●\x1b[0m Memo finds 9 of 10. The next best agent finds 4.",
	"  Memo reads the whole address book first, and the others search the web.",
	"",
	"> ",
].join("\r\n");

/** A held pane's terminal on its saved copy, with the real box under it. */
function CopyWithBox({ showsChat = false }: { showsChat?: boolean }) {
	const container = useRef<HTMLDivElement>(null);
	useEffect(() => {
		savedCopies.setSignedIn(true);
		useWaitingMessagesStore.setState({
			messages: {},
			// A story has no main to hold it.
			queue: async (target, text, read) => {
				const { messages, submit } = useWaitingMessagesStore.getState();
				if (messages[target.terminalId]) return "behind";
				submit(target, text, read);
				return "queued";
			},
		});
		savedCopies.setAgents(
			"story-workspace",
			[
				{
					terminalId: ID,
					agentSessionId: SESSION,
					lastEventType: "Stop",
					lastEventAt: 1,
				},
			],
			SAVED_AT,
		);
		savedCopies.save(ID, {
			buffer: SCREEN,
			currentAt: SAVED_AT,
			cols: 80,
			rows: 16,
			anchor: null,
			proven: true,
		});
		if (!container.current) return;
		registry.mount(ID, container.current, getDefaultTerminalAppearance(), ID, {
			held: true,
		});
		registry.getTerminal(ID)?.focus();
		return () => registry.release(ID);
	}, []);
	const copy = useSyncExternalStore(
		(listener) => registry.onSavedCopyChange(ID, listener),
		() => registry.getSavedCopy(ID),
	);
	const {
		capture,
		hasWaited: _,
		...messages
	} = useMessageBox({
		terminalId: ID,
		paneId: ID,
		workspaceId: "story-workspace",
		hostId: "story-host",
		copy,
		attached: false,
		canWait: true,
		showsTerminal: true,
		afterMs: 3_000,
	});
	const { queue, takeOver } = messages;
	useEffect(() => {
		if (showsChat) return takeOver({ focus: () => {}, addText: () => {} });
	}, [showsChat, takeOver]);
	return (
		<div
			className="flex h-80 w-[640px] max-w-full flex-col bg-background text-foreground"
			{...capture}
		>
			<PaneMessageBox hostName="Mac64" {...messages}>
				<div className="relative min-h-0 flex-1">
					<div ref={container} className="h-full w-full" />
					<div className="absolute top-1.5 right-3 z-10">
						{copy && (
							<SavedCopyLabel
								savedAt={null}
								hostName="Mac64"
								typed={copy.typed?.data ?? null}
								typedCut={false}
							/>
						)}
					</div>
				</div>
				{showsChat && (
					<Button
						disabled={!queue.isOpen}
						onClick={() => queue.add("Do I have her number?", SESSION)}
					>
						Send from the chat
					</Button>
				)}
			</PaneMessageBox>
		</div>
	);
}

const meta = {
	component: CopyWithBox,
} satisfies Meta<typeof CopyWithBox>;

export default meta;
type Story = StoryObj<typeof meta>;

/** As the browser does it: the character goes where the focus is after keydown. */
function press(key: string) {
	const event = new KeyboardEvent("keydown", {
		key,
		bubbles: true,
		cancelable: true,
	});
	if (document.activeElement?.dispatchEvent(event) === false) return;
	if (key.length === 1) document.execCommand("insertText", false, key);
}

export const Empty: Story = {
	play: async ({ canvasElement }) => {
		const box = await within(canvasElement).findByRole(
			"textbox",
			{ name: /agent/ },
			{ timeout: 5_000 },
		);
		await waitFor(() => expect(box).toHaveFocus());
	},
};

export const TypedOnTheCopy: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await waitFor(() =>
			expect(document.activeElement).toBe(registry.getTerminal(ID)?.textarea),
		);
		registry.getTerminal(ID)?.input("xx\x7f\x7fwh", true);
		const box = await canvas.findByRole(
			"textbox",
			{ name: /agent/ },
			{ timeout: 5_000 },
		);
		await waitFor(() => expect(box).toHaveValue("wh"));
		await expect(box).toHaveFocus();

		registry.getTerminal(ID)?.focus();
		for (const key of "y so fast?") press(key);
		await expect(box).toHaveFocus();
		await expect(box).toHaveValue("why so fast?");
		press("Enter");
		await canvas.findByText(/Sends when Mac64 is back/);
		await expect(registry.getSavedCopy(ID)?.typed).toBeNull();
	},
};

/** The chat has a box of its own and shows the message that waits, so this one never comes. */
export const SentFromTheChat: Story = {
	args: { showsChat: true },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const send = await canvas.findByRole(
			"button",
			{ name: "Send from the chat" },
			{ timeout: 5_000 },
		);
		await waitFor(() => expect(send).toBeEnabled(), { timeout: 5_000 });
		await expect(canvas.queryByRole("textbox", { name: /agent/ })).toBeNull();
		send.click();
		await waitFor(() =>
			expect(useWaitingMessagesStore.getState().messages[ID]?.text).toBe(
				"Do I have her number?",
			),
		);
		await waitFor(() => expect(send).toBeDisabled());
		await expect(canvas.queryByRole("textbox", { name: /agent/ })).toBeNull();
	},
};
