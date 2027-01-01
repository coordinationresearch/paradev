import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { useHotkeyOverridesStore } from "renderer/hotkeys/stores";
import { useUndoStack } from "renderer/stores/undo-stack";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
const { cleanup, createEvent, fireEvent, render, act } = await import(
	"@testing-library/react"
);
const { UndoMount } = await import("./UndoMount");

const { overrides } = useHotkeyOverridesStore.getState();
afterAll(async () => {
	useHotkeyOverridesStore.setState({ overrides });
	if (!alreadyRegistered) await GlobalRegistrator.unregister();
});
afterEach(cleanup);
beforeEach(() => {
	useUndoStack.setState({ entries: [] });
	// The test window isn't a Mac's.
	useHotkeyOverridesStore.setState({ overrides: { UNDO: "meta+z" } });
});

const undo = mock(() => {});
/** What the field's own editor does with a ⌘Z it gets. */
const textUndo = mock(() => {});

function view() {
	undo.mockClear();
	textUndo.mockClear();
	const { getByLabelText } = render(
		<>
			<UndoMount />
			<textarea
				aria-label="message"
				onKeyDown={(event) => {
					if (event.metaKey && !event.defaultPrevented) textUndo();
				}}
			/>
			<textarea aria-label="other" />
			<textarea aria-label="terminal" className="xterm-helper-textarea" />
		</>,
	);
	return getByLabelText;
}

const archive = (at?: number) =>
	act(() => useUndoStack.getState().push({ id: "archive", undo, at }));

function pressUndo(field: Element) {
	const event = createEvent.keyDown(field, {
		key: "z",
		code: "KeyZ",
		metaKey: true,
	});
	fireEvent(field, event);
	return event;
}
const wait = () => new Promise((resolve) => setTimeout(resolve, 5));

test("undoes an archive from the message box that took the keyboard", () => {
	const field = view();
	archive();
	expect(pressUndo(field("message")).defaultPrevented).toBe(true);
	expect(undo).toHaveBeenCalledTimes(1);
	expect(textUndo).not.toHaveBeenCalled();
});

test("undoes an archive from a box with words from before it", async () => {
	const field = view();
	fireEvent.input(field("message"), { target: { value: "half a reply" } });
	await wait();
	archive();
	pressUndo(field("message"));
	expect(undo).toHaveBeenCalledTimes(1);
	expect(textUndo).not.toHaveBeenCalled();
});

test("leaves the key to a field the user has written in since", async () => {
	for (const write of [
		(box: Element) => fireEvent.input(box, { target: { value: "no" } }),
		(box: Element) => fireEvent.keyDown(box, { key: "Backspace" }),
		(box: Element) => fireEvent.paste(box),
	]) {
		const field = view();
		archive();
		await wait();
		write(field("message"));
		expect(pressUndo(field("message")).defaultPrevented).toBe(false);
		expect(undo).not.toHaveBeenCalled();
		expect(textUndo).toHaveBeenCalledTimes(1);
		cleanup();
	}
});

test("counts what the user wrote while the archive was still on its way", async () => {
	const field = view();
	const began = Date.now();
	await wait();
	fireEvent.input(field("message"), { target: { value: "no" } });
	await wait();
	archive(began);
	pressUndo(field("message"));
	expect(undo).not.toHaveBeenCalled();
});

test("goes by the field the user is in", async () => {
	const field = view();
	archive();
	await wait();
	fireEvent.input(field("other"), { target: { value: "no" } });
	pressUndo(field("message"));
	expect(undo).toHaveBeenCalledTimes(1);
});

test("undoes from a terminal, whatever the user typed there", async () => {
	const field = view();
	archive();
	await wait();
	fireEvent.keyDown(field("terminal"), { key: "Enter" });
	pressUndo(field("terminal"));
	expect(undo).toHaveBeenCalledTimes(1);
});

test("leaves the key alone with nothing to undo", () => {
	const field = view();
	expect(pressUndo(field("message")).defaultPrevented).toBe(false);
	expect(textUndo).toHaveBeenCalledTimes(1);
});
