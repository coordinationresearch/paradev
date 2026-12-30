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

function Chat({
	name,
	isActive,
	isWaiting = false,
}: {
	name: string;
	isActive: boolean;
	isWaiting?: boolean;
}) {
	const viewRef = useRef<HTMLDivElement>(null);
	const boxRef = useRef<HTMLTextAreaElement>(null);
	const focusBox = useCallback(() => {
		boxRef.current?.focus();
		return boxRef.current;
	}, []);
	const onClick = useBoxKeys(viewRef, { isActive, isWaiting }, focusBox);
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

/** Nobody has used the window yet, as when the user opens a chat that wasn't there. */
const elsewhereNow = () => {
	const field = document.body.appendChild(document.createElement("input"));
	field.focus();
	field.remove();
};

function chats(active = "left") {
	const view = render(
		<>
			<Chat name="left" isActive={active === "left"} />
			<Chat name="right" isActive={active === "right"} />
			<input aria-label="elsewhere" />
			{/* biome-ignore lint/a11y/useSemanticElements: the sidebar's rows are divs */}
			<div role="button" tabIndex={0} data-testid="row" />
			<button type="button">Toolbar</button>
			<div role="dialog" tabIndex={-1} data-testid="popover" />
			<div data-pane-area="right">
				<div data-pane-kind="new-tab" tabIndex={-1} data-testid="new tab">
					<button type="button">Browser</button>
				</div>
				<div data-pane-kind="terminal" tabIndex={-1} data-testid="side chat" />
			</div>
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
		row: view.getByTestId("row"),
		toolbar: view.getByText("Toolbar"),
		popover: view.getByTestId("popover"),
		newTab: view.getByTestId("new tab"),
		browser: view.getByText("Browser"),
		sideChat: view.getByTestId("side chat"),
	};
}
const click = (element: HTMLElement) => {
	fireEvent.pointerDown(element);
	focus(element);
	fireEvent.click(element);
};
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

test("a chat takes the keyboard when it opens, from the row the user opened it with", async () => {
	elsewhereNow();
	const row = document.body.appendChild(document.createElement("div"));
	row.tabIndex = 0;
	click(row);
	const at = chats();
	await frame();
	expect(document.activeElement).toBe(at.box);
	row.remove();
});

test("a chat that opens leaves a field the user writes in alone", async () => {
	const field = document.body.appendChild(document.createElement("input"));
	field.focus();
	const at = chats();
	await frame();
	expect(document.activeElement).toBe(field);
	press("Enter");
	expect(onKey).not.toHaveBeenCalled();

	field.remove();
	press("Enter");
	expect(document.activeElement).toBe(at.box);
	expect(onKey.mock.calls).toEqual([["left Enter"]]);
});

test("Return after a click on a sidebar row is the open chat's", async () => {
	const at = chats();
	await frame();
	click(at.row);
	press("Enter");
	expect(onKey.mock.calls).toEqual([["left Enter"]]);

	focus(at.row);
	press("Enter");
	expect(document.activeElement).toBe(at.row);
});

test("Return after a click on an empty part of the right panel is the chat's, and text isn't", async () => {
	const at = chats();
	await frame();
	click(at.newTab);
	press("h");
	expect(document.activeElement).toBe(at.newTab);
	press("Enter");
	expect(onKey.mock.calls).toEqual([["left Enter"]]);

	click(at.newTab);
	click(at.row);
	press("h");
	expect(document.activeElement).toBe(at.row);
	press("Enter");
	expect(onKey).toHaveBeenCalledTimes(2);
});

test("a button outside the chat, another chat in the right panel, and a popover keep their Return", async () => {
	const at = chats();
	await frame();
	for (const element of [at.browser, at.toolbar, at.sideChat, at.popover]) {
		click(element);
		press("Enter");
		expect(document.activeElement).toBe(element);
	}
	expect(onKey).not.toHaveBeenCalled();
});

test("dictation finds the box after a click on a sidebar row", async () => {
	const at = chats();
	await frame();
	click(at.row);
	await frame();
	expect(document.activeElement).toBe(at.box);

	fireEvent.pointerDown(at.row);
	focus(at.row);
	fireEvent.click(at.row, { metaKey: true });
	await frame();
	expect(document.activeElement).toBe(at.row);

	window.getSelection()?.selectAllChildren(at.toolbar);
	click(at.row);
	await frame();
	expect(document.activeElement).toBe(at.row);
});

test("a click on what keeps its keys leaves the keyboard there", async () => {
	const at = chats();
	await frame();
	for (const element of [
		at.elsewhere,
		at.toolbar,
		at.popover,
		at.newTab,
		at.browser,
		at.sideChat,
	]) {
		click(element);
		await frame();
		expect(document.activeElement).toBe(element);
	}
});

test("a paste goes where Return does", async () => {
	const at = chats();
	await frame();
	click(at.newTab);
	press("v", { metaKey: true });
	expect(document.activeElement).toBe(at.box);

	for (const element of [at.elsewhere, at.toolbar, at.sideChat]) {
		click(element);
		press("v", { metaKey: true });
		expect(document.activeElement).toBe(element);
	}
	expect(onKey).not.toHaveBeenCalledWith("left Enter");
});

test("a chat takes the keyboard from the box of the one the user left", async () => {
	const left = document.body.appendChild(document.createElement("div"));
	const box = left.appendChild(document.createElement("textarea"));
	box.focus();
	left.inert = true;
	const at = chats();
	await frame();
	expect(document.activeElement).toBe(at.box);
	left.remove();
});

test("the box takes a keyboard nobody has when the agent starts to wait", async () => {
	const waits = async (from: string, isSelected = false) => {
		const view = render(<Chat name="left" isActive />);
		await frame();
		const box = view.getByLabelText("left box");
		focus(
			from === "messages"
				? view.getByTestId("left messages")
				: view.getByLabelText(from),
		);
		if (from === "left box") act(() => box.blur());
		if (isSelected) {
			window.getSelection()?.selectAllChildren(view.getByText("left details"));
		}
		view.rerender(<Chat name="left" isActive isWaiting />);
		await frame();
		const isInBox = document.activeElement === box;
		cleanup();
		return isInBox;
	};
	expect(await waits("left box")).toBe(true);
	expect(await waits("left find")).toBe(false);
	expect(await waits("messages")).toBe(false);
	expect(await waits("left box", true)).toBe(false);
});

test("a click that opens the other chat of a split leaves the keyboard to it", async () => {
	const split = (active: string) => (
		<>
			<Chat name="left" isActive={active === "left"} />
			<Chat name="right" isActive={active === "right"} />
			{/* biome-ignore lint/a11y/useSemanticElements: the sidebar's rows are divs */}
			<div role="button" tabIndex={0} data-testid="row" />
		</>
	);
	const view = render(split("left"));
	await frame();
	click(view.getByTestId("row"));
	view.rerender(split("right"));
	await frame();
	expect(document.activeElement).toBe(view.getByLabelText("right box"));
});
