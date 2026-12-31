import { afterAll, afterEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { PromptInputCommand } from "../../types";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { act, cleanup, fireEvent, render } = await import(
	"@testing-library/react"
);
const { CONTROLLED_TEXT_INSERTION_COMMAND, getNearestEditorFromDOMNode } =
	await import("lexical");
const { PromptInput } = await import("../../PromptInput");
const { draftText } = await import("../draftSegments");

afterAll(() => {
	if (!alreadyRegistered) GlobalRegistrator.unregister();
});

const MODELS = [
	["Opus", "Claude"],
	["Sonnet", "Claude"],
	["Haiku", "Claude"],
	["Astra", "Codex"],
	["Sol", "Codex"],
] as const;
const COMPUTERS = ["Mac64", "Studio32", "Opus Mac", "Haiku"];
const NUMBERED = ["Mac128", "Mac64", "Studio32"];

describe("/ in the composer", () => {
	afterEach(cleanup);

	const settle = () => new Promise((resolve) => setTimeout(resolve, 1));

	function open(initial: string, names = COMPUTERS) {
		const onPick = mock((_title: string) => {});
		const models = MODELS.flatMap(([name, group]) =>
			["", " Low", " High", " Max"].map(
				(effort): PromptInputCommand => ({
					id: name + effort,
					title: name + effort,
					group,
					inline: true,
					typed: "model",
					variant: effort !== "",
					onSelect: () => onPick(name + effort),
				}),
			),
		);
		const computers = names.map(
			(name): PromptInputCommand => ({
				id: `computer:${name}`,
				title: name,
				searchAliases: name.match(/\d+$/) ?? undefined,
				group: "Computer",
				inline: true,
				typed: "computer",
				onSelect: () => onPick(`on ${name}`),
			}),
		);
		const commands = [...models, ...computers];
		let sent = "";
		const view = render(
			<PromptInput
				commands={commands}
				draft={{ segments: [{ type: "text", text: initial }], attachments: [] }}
				mentionProviders={[]}
				onDraftChange={(draft) => {
					sent = draftText(draft.segments);
				}}
			/>,
		);
		const editable = view.container.querySelector(
			"[contenteditable]",
		) as HTMLElement;
		const caret = async (offset: number) => {
			const node = editable.querySelector("[data-lexical-text]")?.firstChild;
			if (!node) throw new Error("no text");
			await act(async () => {
				editable.focus();
				document.getSelection()?.setBaseAndExtent(node, offset, node, offset);
				document.dispatchEvent(new Event("selectionchange"));
				await settle();
			});
		};
		const insert = (text: string) =>
			act(async () => {
				const editor = getNearestEditorFromDOMNode(editable);
				if (!editor) throw new Error("no editor");
				editor.dispatchCommand(CONTROLLED_TEXT_INSERTION_COMMAND, text);
				await settle();
			});
		const type = async (text: string) => {
			for (const char of text) await insert(char);
		};
		const press = (key: string) =>
			act(async () => {
				fireEvent.keyDown(editable, { key, code: key });
				await settle();
			});
		const options = () =>
			[...document.querySelectorAll('[role="option"]')].map(
				(option) => option.textContent ?? "",
			);
		return { caret, insert, type, press, options, onPick, sent: () => sent };
	}

	test("lists the models, filters as the user types, and Enter takes the token out", async () => {
		const box = open("fix the login bug /");
		await box.caret(19);
		expect(box.options()).toEqual([
			...MODELS.map(([name]) => name),
			...COMPUTERS,
		]);
		await box.type("so");
		expect(box.options()).toEqual(["Sonnet", "Sol"]);
		await box.press("ArrowDown");
		await box.press("Enter");
		expect(box.onPick).toHaveBeenCalledWith("Sol");
		expect(box.sent().trim()).toBe("fix the login bug");
	});

	test("a space after the name offers the efforts, and Tab picks one", async () => {
		const box = open("fix it /sonnet");
		await box.caret(14);
		await box.type(" ");
		expect(box.options()).toEqual([
			"Sonnet",
			"Sonnet Low",
			"Sonnet High",
			"Sonnet Max",
		]);
		await box.type("h");
		expect(box.options()).toEqual(["Sonnet High"]);
		await box.press("Tab");
		expect(box.onPick).toHaveBeenCalledWith("Sonnet High");
		expect(box.sent().trim()).toBe("fix it");
	});

	test("typing past a model picks it, and a second one stays in the prompt", async () => {
		const box = open("/");
		await box.caret(1);
		await box.type("opus max compare /haiku and");
		expect(box.onPick.mock.calls).toEqual([["Opus Max"]]);
		expect(box.sent()).toBe("compare /haiku and");
	});

	test("types past one model and one computer, in either order", async () => {
		for (const [text, picked] of [
			["opus max /studio32 fix /mac64 it", ["Opus Max", "on Studio32"]],
			["studio32 /opus max fix /mac64 it", ["on Studio32", "Opus Max"]],
		] as const) {
			const box = open("/");
			await box.caret(1);
			await box.type(text);
			expect(box.onPick.mock.calls.flat()).toEqual([...picked]);
			expect(box.sent()).toBe("fix /mac64 it");
			cleanup();
		}
	});

	test("a model picked from the list leaves the computer to type", async () => {
		const box = open("/son");
		await box.caret(4);
		await box.press("Enter");
		await box.type("/mac64 fix it");
		expect(box.onPick.mock.calls).toEqual([["Sonnet"], ["on Mac64"]]);
		expect(box.sent().trim()).toBe("fix it");
	});

	test("a computer with a space in its name is listed, and picking it settles the computer", async () => {
		const box = open("/mac");
		await box.caret(4);
		expect(box.options()).toEqual(["Opus Mac"]);
		await box.press("Enter");
		await box.type("fix /mac64 it");
		expect(box.onPick.mock.calls).toEqual([["on Opus Mac"]]);
		expect(box.sent().trim()).toBe("fix /mac64 it");
	});

	test("a computer's number lists it in the middle of a sentence, and Enter takes the token out", async () => {
		const box = open("what about it? /", NUMBERED);
		await box.caret(16);
		await box.type("128");
		expect(box.options()).toEqual(["Mac128"]);
		await box.press("Enter");
		expect(box.onPick.mock.calls).toEqual([["on Mac128"]]);
		expect(box.sent().trim()).toBe("what about it?");
		cleanup();
		const shared = open("run it /", NUMBERED);
		await shared.caret(8);
		await shared.type("64");
		expect(shared.options()).toEqual(["Mac64", "Studio32"]);
	});

	test("typing past a number picks the one computer that has it, and none when two do", async () => {
		const box = open("/", NUMBERED);
		await box.caret(1);
		await box.type("64 or /128 fix it");
		expect(box.onPick.mock.calls).toEqual([["on Mac128"]]);
		expect(box.sent()).toBe("/64 or fix it");
	});

	test("a second model name never picks the computer that shares it", async () => {
		const box = open("/");
		await box.caret(1);
		await box.type("opus compare /haiku with");
		expect(box.onPick.mock.calls).toEqual([["Opus"]]);
		expect(box.sent()).toBe("compare /haiku with");
	});

	test("Escape closes the list and keeps the text", async () => {
		const box = open("use /opus");
		await box.caret(9);
		await box.press("Escape");
		expect(box.options()).toEqual([]);
		await box.type(" and");
		expect(box.onPick).not.toHaveBeenCalled();
		expect(box.sent()).toBe("use /opus and");
	});

	test("pasting a model name, or typing inside a word, picks nothing", async () => {
		const box = open("inspect ");
		await box.caret(8);
		await box.insert("/opus now");
		expect(box.onPick).not.toHaveBeenCalled();
		expect(box.sent()).toBe("inspect /opus now");
		cleanup();
		const inside = open("compare /opus highlighter");
		await inside.caret(18);
		await inside.type(" ");
		expect(inside.onPick).not.toHaveBeenCalled();
		expect(inside.sent()).toBe("compare /opus high lighter");
	});

	test("/review and a path pick nothing", async () => {
		for (const text of ["/review", "read /opus/notes"]) {
			const box = open(text);
			await box.caret(text.length);
			expect(box.options()).toEqual([]);
			await box.type(" now");
			expect(box.onPick).not.toHaveBeenCalled();
			expect(box.sent()).toBe(`${text} now`);
			cleanup();
		}
	});
});
