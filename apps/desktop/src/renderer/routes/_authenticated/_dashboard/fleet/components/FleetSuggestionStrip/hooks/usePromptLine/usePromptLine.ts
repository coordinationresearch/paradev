import type { Terminal } from "@xterm/xterm";
import { type RefObject, useLayoutEffect, useState } from "react";
import { agentInput } from "../../utils/agentInput";

/** The agent draws its mark and a space before what the user types. */
const MARK_COLS = 2;

/** Where text starts in the agent's empty input box, in the box the terminal is drawn in. */
export interface PromptLine {
	left: number;
	top: number;
	width: number;
	rowHeight: number;
	/** The agent's mark and the space after it. */
	markWidth: number;
	/** Claude Code draws a line under its box. Codex draws a band. */
	hasLine: boolean;
	/** That band's color, when the terminal has another. */
	background: string | undefined;
}

function promptLine(terminal: Terminal, over: Element): PromptLine | null {
	const screen = terminal.element?.querySelector(".xterm-screen");
	const input = screen ? agentInput(terminal) : null;
	const row = input?.waitingRow ?? null;
	if (!screen || row === null) return null;
	const box = screen.getBoundingClientRect();
	const from = over.getBoundingClientRect();
	const markWidth = (MARK_COLS * box.width) / terminal.cols;
	const rowHeight = box.height / terminal.rows;
	return {
		left: box.left - from.left + markWidth,
		top: box.top - from.top + row * rowHeight,
		width: box.width - markWidth,
		rowHeight,
		markWidth,
		hasLine: !input?.band,
		background: input?.band?.color,
	};
}

const isSame = (a: PromptLine | null, b: PromptLine | null) =>
	a === b ||
	(a !== null &&
		b !== null &&
		a.left === b.left &&
		a.top === b.top &&
		a.width === b.width &&
		a.markWidth === b.markWidth &&
		a.hasLine === b.hasLine &&
		a.background === b.background &&
		a.rowHeight === b.rowHeight);

/**
 * Follows the agent's empty input box on the screen while `isWanted`. `isEmpty`
 * reads the screen again, since a key may come before the last change is drawn.
 */
export function usePromptLine({
	terminal,
	surfaceRef,
	isWanted,
}: {
	terminal: Terminal | null;
	surfaceRef: RefObject<HTMLElement | null>;
	isWanted: boolean;
}): { line: PromptLine | null; isEmpty: () => boolean } {
	const [line, setLine] = useState<PromptLine | null>(null);
	useLayoutEffect(() => {
		const over = surfaceRef.current?.parentElement;
		if (!isWanted || !terminal || !over) return;
		const read = () => {
			const next = promptLine(terminal, over);
			setLine((last) => (isSame(last, next) ? last : next));
		};
		read();
		const listeners = [
			terminal.onRender(read),
			terminal.onScroll(read),
			terminal.onResize(read),
		];
		return () => {
			for (const listener of listeners) listener.dispose();
			setLine(null);
		};
	}, [terminal, surfaceRef, isWanted]);
	const isEmpty = () =>
		terminal !== null && (agentInput(terminal)?.waitingRow ?? null) !== null;
	return { line, isEmpty };
}
