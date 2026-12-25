import { mergeRegister } from "@lexical/utils";
import {
	$getRoot,
	$getSelection,
	$isRangeSelection,
	$isTextNode,
	$onUpdate,
	COMMAND_PRIORITY_CRITICAL,
	HISTORIC_TAG,
	HISTORY_PUSH_TAG,
	KEY_ESCAPE_COMMAND,
	type LexicalEditor,
} from "lexical";
import type { PromptInputCommand } from "../../types";
import { $isInCode } from "../isInCode";
import { $commandTokenStart, $textAfterCaret } from "../matchCommandToken";
import { typedCommand } from "./typedCommand";

function $typedAtCaret(commands: PromptInputCommand[]) {
	const selection = $getSelection();
	if (!$isRangeSelection(selection) || !selection.isCollapsed()) return null;
	const node = selection.anchor.getNode();
	if (!$isTextNode(node) || $isInCode()) return null;
	if (/^\S/.test($textAfterCaret())) return null;
	const text = node.getTextContent().slice(0, selection.anchor.offset);
	const found = typedCommand(text, $commandTokenStart(), commands);
	return found && { ...found, node, caret: text.length };
}

const $textSize = () => $getRoot().getTextContentSize();

/**
 * Fleet: picks a `typed` command the user types past, once per composer for each
 * setting: a model, a computer. After that, or an Escape on the menu, a later
 * "/opus" in the prompt is words, not a pick.
 */
export function registerTypedCommand(
	editor: LexicalEditor,
	{
		commands,
		isMenuOpen,
		onPick,
	}: {
		commands: () => PromptInputCommand[];
		isMenuOpen: () => boolean;
		onPick: (command: PromptInputCommand) => void;
	},
): { settle: (setting: string) => void; unregister: () => void } {
	let dismissed = false;
	const settled = new Set<string>();
	const settle = (setting: string) => {
		settled.add(setting);
	};
	const unregister = mergeRegister(
		editor.registerCommand(
			KEY_ESCAPE_COMMAND,
			() => {
				if (isMenuOpen()) dismissed = true;
				return false;
			},
			COMMAND_PRIORITY_CRITICAL,
		),
		editor.registerUpdateListener(
			({ dirtyLeaves, editorState, prevEditorState, tags }) => {
				if (dismissed || dirtyLeaves.size === 0 || tags.has(HISTORIC_TAG))
					return;
				if (editor.isComposing()) return;
				const grew =
					editorState.read($textSize) - prevEditorState.read($textSize);
				if (grew !== 1) return;
				const setting = editorState.read(
					() => $typedAtCaret(commands())?.command.typed,
				);
				if (!setting || settled.has(setting)) return;
				settle(setting);
				editor.update(
					() => {
						const found = $typedAtCaret(commands());
						if (!found) return;
						const removed = found.end - found.start;
						found.node.spliceText(found.start, removed, "");
						found.node.select(found.caret - removed, found.caret - removed);
						$onUpdate(() => onPick(found.command));
					},
					{ tag: HISTORY_PUSH_TAG },
				);
			},
		),
	);
	return { settle, unregister };
}
