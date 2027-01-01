import { type SyntheticEvent, useLayoutEffect, useRef, useState } from "react";
import { useHotkey } from "renderer/hotkeys";
import { editableName, renamedTo } from "../../../../utils/sessionRename";

/** Renames the open session by a click on its name or ⌃⌥R. */
export function useSessionRename(
	name: string,
	/** False when the rename couldn't start. */
	onRename: (next: string) => boolean,
	/** At the top of the chat, not in the title bar. */
	isInHead: boolean,
) {
	const [draft, setDraft] = useState<string | null>(null);
	// Held until the list has the new name, so the old one doesn't flash.
	const [pending, setPending] = useState<{ from: string; to: string } | null>(
		null,
	);
	if (pending && name !== pending.from) setPending(null);
	const focusedBefore = useRef<Element | null>(null);
	const nameRef = useRef<HTMLButtonElement>(null);
	const [held, setHeld] = useState({ width: 0, isInHead });
	const selection = useRef<[number, number] | null>(null);

	const open = () => {
		selection.current = null;
		setHeld({
			width: nameRef.current?.getBoundingClientRect().width ?? 0,
			isInHead,
		});
		setDraft(editableName(name));
	};

	useHotkey("FLEET_RENAME", (event) => {
		if (event.repeat || draft !== null) return;
		focusedBefore.current = document.activeElement;
		open();
	});

	// Enter and Escape give the keyboard back to the terminal; a click
	// elsewhere has already taken it from the box.
	const close = () => {
		const back = focusedBefore.current;
		if (
			document.activeElement instanceof HTMLInputElement &&
			back instanceof HTMLElement
		) {
			requestAnimationFrame(() => back.focus());
		}
		setDraft(null);
	};

	const submit = () => {
		if (draft === null) return;
		close();
		const next = renamedTo(name, draft);
		if (next && onRename(next)) setPending({ from: name, to: next });
	};

	// A box that moved with its name is a new one, which selects all its text.
	// biome-ignore lint/correctness/useExhaustiveDependencies: isInHead is when it moves
	useLayoutEffect(() => {
		const box = document.activeElement;
		if (selection.current && box instanceof HTMLInputElement)
			box.setSelectionRange(...selection.current);
	}, [isInHead]);

	return {
		shownName: pending?.to ?? name,
		draft,
		setDraft,
		heldWidth: held.isInHead === isInHead ? held.width : 0,
		onSelect: ({ target }: SyntheticEvent) => {
			if (!(target instanceof HTMLInputElement)) return;
			selection.current = [
				target.selectionStart ?? 0,
				target.selectionEnd ?? 0,
			];
		},
		submit,
		close,
		buttonProps: {
			ref: nameRef,
			onPointerDown: () => {
				focusedBefore.current = document.activeElement;
			},
			onClick: open,
		},
	};
}

export type SessionRename = ReturnType<typeof useSessionRename>;
