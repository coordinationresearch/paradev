import { afterAll, afterEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { TextFormatType } from "lexical";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { act, cleanup, fireEvent, render } = await import(
	"@testing-library/react"
);
const { IS_APPLE } = await import("@lexical/utils");
const {
	$getRoot,
	$getSelection,
	$isRangeSelection,
	getNearestEditorFromDOMNode,
} = await import("lexical");
const { PromptInput } = await import("../../PromptInput");

afterEach(cleanup);
afterAll(() => {
	if (!alreadyRegistered) GlobalRegistrator.unregister();
});

const SHORTCUTS: [key: string, format: TextFormatType][] = [
	["b", "bold"],
	["i", "italic"],
];

async function pressFormatShortcut(key: string, selection: "word" | "caret") {
	const view = render(
		<PromptInput
			commands={[]}
			draft={{ segments: [{ type: "text", text: "hello" }], attachments: [] }}
			mentionProviders={[]}
		/>,
	);
	const editable = view.container.querySelector(
		"[contenteditable]",
	) as HTMLElement;
	const editor = getNearestEditorFromDOMNode(editable);
	if (!editor) throw new Error("composer has no Lexical editor");
	const text = editable.querySelector("[data-lexical-text]")?.firstChild;
	if (!text) throw new Error("draft text did not load");
	await act(async () => {
		editable.focus();
		document
			.getSelection()
			?.setBaseAndExtent(text, selection === "word" ? 0 : 5, text, 5);
	});

	const reachedDocument: Event[] = [];
	const onDocumentKeyDown = (event: Event) => reachedDocument.push(event);
	const event = new KeyboardEvent("keydown", {
		key,
		code: `Key${key.toUpperCase()}`,
		...(IS_APPLE ? { metaKey: true } : { ctrlKey: true }),
		bubbles: true,
		cancelable: true,
	});
	document.addEventListener("keydown", onDocumentKeyDown);
	try {
		await act(async () => {
			editable.dispatchEvent(event);
		});
	} finally {
		document.removeEventListener("keydown", onDocumentKeyDown);
	}

	const formatted = (format: TextFormatType) =>
		editor.getEditorState().read(() => {
			const current = $getSelection();
			return (
				$getRoot()
					.getAllTextNodes()
					.some((node) => node.hasFormat(format)) ||
				($isRangeSelection(current) && current.hasFormat(format))
			);
		});
	return {
		event,
		reachedDocument: reachedDocument.includes(event),
		formatted,
	};
}

test.each(
	SHORTCUTS,
)("mod+%s formats selected text and keeps the key from app hotkeys", async (key, format) => {
	const result = await pressFormatShortcut(key, "word");
	expect(result.formatted(format)).toBe(true);
	expect(result.reachedDocument).toBe(false);
});

test.each(
	SHORTCUTS,
)("Ctrl+%s with a caret formats the next text and keeps the key from app hotkeys", async (key, format) => {
	expect(IS_APPLE).toBe(false);
	const result = await pressFormatShortcut(key, "caret");
	expect(result.formatted(format)).toBe(true);
	expect(result.reachedDocument).toBe(false);
});

test("one undo takes back a chip inserted right after typing", async () => {
	const { UNDO_COMMAND } = await import("lexical");
	const { createRef } = await import("react");
	const ref = createRef<import("../../types").PromptInputHandle>();
	const view = render(
		<PromptInput
			ref={ref}
			commands={[]}
			draft={{ segments: [{ type: "text", text: "use " }], attachments: [] }}
			mentionProviders={[]}
		/>,
	);
	const editable = view.container.querySelector(
		"[contenteditable]",
	) as HTMLElement;
	const editor = getNearestEditorFromDOMNode(editable);
	if (!editor) throw new Error("composer has no Lexical editor");
	await act(async () => {
		editor.update(() => $getRoot().selectEnd());
	});
	for (const char of "/find") {
		await act(async () => {
			editor.update(() => {
				const selection = $getSelection();
				if ($isRangeSelection(selection)) selection.insertText(char);
			});
		});
	}
	await act(async () => {
		editor.update(() => {
			const selection = $getSelection();
			if (!$isRangeSelection(selection)) return;
			const node = selection.anchor.getNode();
			node.setTextContent("use ");
			node.selectEnd();
		});
		ref.current?.insertChip({
			label: "Find skills",
			serialized: "$find-skills",
		});
	});
	await act(async () => {
		editor.dispatchCommand(UNDO_COMMAND, undefined);
	});
	expect(editor.getEditorState().read(() => $getRoot().getTextContent())).toBe(
		"use /find",
	);
});

test.each([
	["Use /zzzz", false],
	["Use /cod", true],
])("ArrowUp after %j is taken by the menu only when a command matches", async (typed, taken) => {
	const { KEY_ARROW_UP_COMMAND } = await import("lexical");
	const view = render(
		<PromptInput
			commands={[
				{
					id: "code-review",
					title: "/code-review",
					inline: true,
					onSelect: () => {},
				},
			]}
			mentionProviders={[]}
		/>,
	);
	const editable = view.container.querySelector(
		"[contenteditable]",
	) as HTMLElement;
	const editor = getNearestEditorFromDOMNode(editable);
	if (!editor) throw new Error("composer has no Lexical editor");
	await act(async () => {
		editable.focus();
		editor.update(() => $getRoot().selectEnd());
	});
	for (const char of typed) {
		await act(async () => {
			editor.update(() => {
				const selection = $getSelection();
				if ($isRangeSelection(selection)) selection.insertText(char);
			});
		});
	}
	const event = new KeyboardEvent("keydown", {
		key: "ArrowUp",
		cancelable: true,
	});
	let handled = false;
	await act(async () => {
		handled = editor.dispatchCommand(KEY_ARROW_UP_COMMAND, event);
	});
	expect(handled).toBe(taken);
});

test("send waits while an attached file is still uploading", () => {
	const file = new File(["x"], "shot.png", { type: "image/png" });
	const onSubmit = mock(() => {});
	const props = {
		commands: [],
		mentionProviders: [],
		draft: { segments: [], attachments: [{ id: "a", file }] },
		onSubmit,
	};
	const view = render(<PromptInput {...props} uploading={new Set([file])} />);
	const send = () => view.getByRole("button", { name: "Send message" });
	expect(send()).toHaveProperty("disabled", true);
	expect(send().querySelector('[data-slot="spinning-icon"]')).toBeNull();
	expect(view.getByRole("status").textContent).toBe("Uploading…");
	fireEvent.click(send());
	expect(onSubmit).not.toHaveBeenCalled();

	view.rerender(<PromptInput {...props} uploading={new Set()} />);
	expect(send()).toHaveProperty("disabled", false);
	expect(view.getByRole("status").textContent).toBe("");
	fireEvent.click(send());
	expect(onSubmit).toHaveBeenCalledTimes(1);
});

test("⌘↩ on an empty composer asks to steer the queue, and plain Enter does not", async () => {
	const { KEY_ENTER_COMMAND } = await import("lexical");
	const onSubmit = mock(() => {});
	const onEmptyModifierSubmit = mock(() => {});
	const view = render(
		<PromptInput
			commands={[]}
			mentionProviders={[]}
			onSubmit={onSubmit}
			onEmptyModifierSubmit={onEmptyModifierSubmit}
		/>,
	);
	const editable = view.container.querySelector(
		"[contenteditable]",
	) as HTMLElement;
	const editor = getNearestEditorFromDOMNode(editable);
	if (!editor) throw new Error("composer has no Lexical editor");
	const press = (init: KeyboardEventInit) =>
		act(async () => {
			editor.dispatchCommand(
				KEY_ENTER_COMMAND,
				new KeyboardEvent("keydown", {
					key: "Enter",
					cancelable: true,
					...init,
				}),
			);
		});
	await press({});
	expect(onEmptyModifierSubmit).not.toHaveBeenCalled();
	await press({ metaKey: true });
	expect(onEmptyModifierSubmit).toHaveBeenCalledTimes(1);
	expect(onSubmit).not.toHaveBeenCalled();
});

// Chromium moves focus with the selection only in the frame that has the
// keyboard, so ⌘N from a page pane opened a composer without the cursor.
test("a composer that opens takes the cursor even when moving the selection doesn't", async () => {
	const frame = document.createElement("iframe");
	document.body.append(frame);
	frame.focus();
	const view = render(
		<PromptInput autoFocus commands={[]} mentionProviders={[]} />,
	);
	await act(async () => {});
	expect(document.activeElement).toBe(
		view.container.querySelector("[contenteditable]"),
	);
	frame.remove();
});

test("a keys-only box has no +, microphone or Send, and shows Send while it starts", async () => {
	const labels = async (props: { keysOnly?: boolean; pending?: boolean }) => {
		const view = render(
			<PromptInput
				allowEmptySubmit
				commands={[]}
				dictation={{ transcribe: async () => "" }}
				draft={{
					segments: [{ type: "text", text: "fix the timer" }],
					attachments: [],
				}}
				layout="stacked"
				mentionProviders={[]}
				{...props}
			/>,
		);
		await act(async () => {});
		const found = [
			...view.container.querySelectorAll("[data-composer-footer] button"),
		].map((button) => button.getAttribute("aria-label"));
		view.unmount();
		return found;
	};
	expect(await labels({})).toEqual([
		"Add files, apps, and more",
		"Dictate",
		"Send message",
	]);
	expect(await labels({ keysOnly: true })).toEqual([]);
	expect(await labels({ keysOnly: true, pending: true })).toEqual([
		"Send message",
	]);
});

test("a stacked box that starts a session has round buttons, and lights Send once it has words", async () => {
	const sendClass = async (text: string, allowEmptySubmit: boolean) => {
		const view = render(
			<PromptInput
				allowEmptySubmit={allowEmptySubmit}
				commands={[]}
				draft={{ segments: [{ type: "text", text }], attachments: [] }}
				layout="stacked"
				mentionProviders={[]}
			/>,
		);
		await act(async () => {});
		const send = view.container.querySelector<HTMLButtonElement>(
			"[aria-label='Send message']",
		);
		if (!send) throw new Error("no send button");
		const found = { classes: [...send.classList], disabled: send.disabled };
		view.unmount();
		return found;
	};
	const empty = await sendClass("", true);
	expect(empty.disabled).toBe(false);
	expect(empty.classes).toContain("rounded-full");
	expect(empty.classes).toContain("bg-secondary");
	const written = await sendClass("fix the timer", true);
	expect(written.classes).toContain("rounded-full");
	expect(written.classes).toContain("bg-primary");
	const chat = await sendClass("fix the timer", false);
	expect(chat.classes).toContain("rounded-md");
});
