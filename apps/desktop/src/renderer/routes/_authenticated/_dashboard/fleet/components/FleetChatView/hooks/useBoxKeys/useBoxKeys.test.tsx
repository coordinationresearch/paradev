import { afterAll, afterEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { useCallback, useRef } from "react";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
const { act, cleanup, fireEvent, render } = await import(
	"@testing-library/react"
);
const { focusedSince } = await import("../../../../utils/focusSince");
const { useBoxKeys } = await import("./useBoxKeys");

const onKey = mock((_key: string) => {});
/** How long the user had been in the chat, by what the box's focus event says. */
const onArrive = mock((_forMs: number) => {});

function Chat({ name, isActive }: { name: string; isActive: boolean }) {
	const viewRef = useRef<HTMLDivElement>(null);
	const boxRef = useRef<HTMLTextAreaElement>(null);
	const focusBox = useCallback(() => {
		boxRef.current?.focus();
		return boxRef.current;
	}, []);
	const onClick = useBoxKeys(viewRef, isActive, focusBox);
	return (
		<div data-pane-kind="terminal" tabIndex={-1}>
			{/* biome-ignore lint/a11y/noStaticElementInteractions: stands in for the chat view */}
			{/* biome-ignore lint/a11y/useKeyWithClickEvents: stands in for the chat view */}
			<div ref={viewRef} onClick={onClick}>
				<div
					data-chat-viewport=""
					data-testid={`${name} messages`}
					// biome-ignore lint/a11y/noNoninteractiveTabindex: the list of messages scrolls by key
					tabIndex={0}
				>
					<button type="button">{name} details</button>
					<input aria-label={`${name} find`} />
				</div>
				<textarea
					ref={boxRef}
					aria-label={`${name} box`}
					onFocus={() => onArrive(performance.now() - focusedSince())}
					onKeyDown={(event) => onKey(`${name} ${event.key}`)}
				/>
			</div>
		</div>
	);
}

function chats(active = "left") {
	const view = render(
		<>
			<Chat name="left" isActive={active === "left"} />
			<Chat name="right" isActive={active === "right"} />
			<input aria-label="elsewhere" />
		</>,
	);
	const box = view.getByLabelText("left box");
	return {
		box,
		messages: view.getByTestId("left messages"),
		details: view.getByText("left details"),
		find: view.getByLabelText("left find"),
		rightBox: view.getByLabelText("right box"),
		elsewhere: view.getByLabelText("elsewhere"),
	};
}
const focus = (element: HTMLElement) => act(() => element.focus());
const press = (key: string, more = {}) =>
	fireEvent.keyDown(document.activeElement ?? document.body, { key, ...more });
const frame = () => act(() => new Promise((done) => setTimeout(done, 40)));

afterEach(() => {
	cleanup();
	onKey.mockReset();
	onArrive.mockReset();
	window.getSelection()?.removeAllRanges();
});
afterAll(async () => {
	if (!alreadyRegistered) await GlobalRegistrator.unregister();
});

test("Return on the messages is the box's, once", () => {
	const at = chats();
	focus(at.messages);
	press("Enter");
	expect(document.activeElement).toBe(at.box);
	expect(onKey.mock.calls).toEqual([["left Enter"]]);
});

test("Return with the keyboard nowhere is the box's in the chat the user last used", () => {
	const at = chats();
	focus(at.box);
	act(() => at.box.blur());
	press("Enter");
	expect(onKey.mock.calls).toEqual([["left Enter"]]);

	focus(at.rightBox);
	act(() => at.rightBox.blur());
	press("Enter");
	expect(onKey).toHaveBeenCalledTimes(1);
});

test("the box counts the time the user was already in the chat", async () => {
	const at = chats();
	focus(at.messages);
	await frame();
	press("Enter");
	expect(onArrive.mock.calls[0]?.[0]).toBeGreaterThanOrEqual(30);
});

test("text moves the keyboard to the box, and keys for the messages don't", () => {
	const at = chats();
	focus(at.messages);
	for (const key of [" ", "ArrowDown", "PageUp", "Escape", "Shift"]) press(key);
	press("c", { metaKey: true });
	expect(document.activeElement).toBe(at.messages);
	press("h");
	expect(document.activeElement).toBe(at.box);
});

test("a field or a button keeps its keys", () => {
	const at = chats();
	for (const element of [at.find, at.elsewhere, at.details]) {
		focus(element);
		press("Enter");
		expect(document.activeElement).toBe(element);
	}
	expect(onKey).not.toHaveBeenCalled();
});

test("a button the user clicked gives its Return to the box, and one the user tabbed back to doesn't", () => {
	const at = chats();
	fireEvent.pointerDown(at.details);
	focus(at.details);
	press("Enter");
	expect(onKey.mock.calls).toEqual([["left Enter"]]);

	fireEvent.pointerDown(at.details);
	press("Tab");
	focus(at.details);
	press("Enter");
	expect(document.activeElement).toBe(at.details);
});

test("after the user wrote outside the panes, a Return with the keyboard nowhere sends nothing", () => {
	const at = chats();
	focus(at.box);
	focus(at.elsewhere);
	act(() => at.elsewhere.blur());
	press("Enter");
	expect(onKey).not.toHaveBeenCalled();
});

test("a chat that isn't the active pane takes nothing", () => {
	const at = chats("right");
	focus(at.messages);
	press("Enter");
	expect(document.activeElement).toBe(at.messages);
});

test("a click on the messages puts the keyboard in the box, unless the user selected text", async () => {
	const at = chats();
	fireEvent.pointerDown(at.messages);
	focus(at.messages);
	fireEvent.click(at.messages);
	await frame();
	expect(document.activeElement).toBe(at.box);

	focus(at.messages);
	window.getSelection()?.selectAllChildren(at.details);
	fireEvent.click(at.messages);
	await frame();
	expect(document.activeElement).toBe(at.messages);
});
