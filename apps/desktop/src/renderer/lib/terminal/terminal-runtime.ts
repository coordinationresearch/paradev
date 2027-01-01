import { FRESH_SHELL_INPUT_MODE_RESET } from "@superset/shared/leaked-input-mode-reclaim";
import { installTerminalWheelEventHandler } from "@superset/shared/terminal-wheel-handler";
import { FitAddon } from "@xterm/addon-fit";
import type { ProgressAddon } from "@xterm/addon-progress";
import type { SearchAddon } from "@xterm/addon-search";
import { SerializeAddon } from "@xterm/addon-serialize";
import { Terminal as XTerm } from "@xterm/xterm";
import { DEFAULT_TERMINAL_SCROLLBACK } from "shared/constants";
import type { SavedTerminalCopy } from "shared/types/saved-copies";
import {
	applyTerminalFontFamilyCssVariable,
	type TerminalAppearance,
} from "./appearance";
import { scheduleFontSettleRefit } from "./font-settle";
import {
	cancelParserIdleWork,
	createParserIdleGate,
	type ParserIdleGate,
	runWhenParserIdle,
	wrapWrite,
} from "./parser-idle-gate";
import { fitsInCopy } from "./saved-copies";
import { savedCopies } from "./saved-copies-files";
import { loadAddons } from "./terminal-addons";
import { installTerminalCopyHandler } from "./terminal-copy";
import {
	type ImagePasteOverride,
	installImagePasteFallback,
} from "./terminal-image-paste-fallback";
import { installTerminalKeyEventHandler } from "./terminal-key-event-handler";
import { getTerminalParkingContainer } from "./terminal-parking";
import { installTerminalVersionReply } from "./terminal-version-reply";
import { installInputModeReclaimer } from "./terminalInputModeReclaimer";

/** Less scrollback when the copy is over the size limit. */
const SERIALIZE_SCROLLBACKS = [1000, 500, 200, 0];
const DEFAULT_COLS = 120;
const DEFAULT_ROWS = 32;
const RESIZE_DEBOUNCE_MS = 75;

export interface TerminalRuntime {
	terminalId: string;
	terminal: XTerm;
	fitAddon: FitAddon;
	serializeAddon: SerializeAddon;
	searchAddon: SearchAddon | null;
	progressAddon: ProgressAddon | null;
	wrapper: HTMLDivElement;
	container: HTMLDivElement | null;
	gate: ParserIdleGate;
	resizeObserver: ResizeObserver | null;
	_disposeResizeObserver: (() => void) | null;
	lastCols: number;
	lastRows: number;
	/** The width the initial contents were laid out for. */
	initialCols: number;
	/** Fleet: false until fitted to its pane; its size is the saved one or a default. */
	isMeasured: boolean;
	_disposeAddons: (() => void) | null;
	_setLigaturesEnabled: ((enabled: boolean) => void) | null;
	ligaturesEnabled: boolean;
	/** The cursor blinks by the user's setting, but never on a saved copy. */
	cursorBlink: boolean;
	cursorStill: boolean;
	_disposeImagePasteFallback: (() => void) | null;
	_disposeCopyHandler: (() => void) | null;
	/**
	 * When set, image/file pastes call this with the clipboard files instead
	 * of forwarding Ctrl+V — used for workspaces whose PTY runs on another
	 * machine, where the TUI can't see the local clipboard.
	 */
	imagePasteOverride: ImagePasteOverride | null;
	/**
	 * How this runtime's xterm was seeded: from the persisted localStorage
	 * snapshot (its seq anchor pairs with it), from a sibling instance's
	 * serialize (content of unknown stream position), or empty. Drives the
	 * transport's `?seq=` attach mode.
	 */
	initialContent: "restored" | "seeded" | "none";
}

function createTerminal(
	cols: number,
	rows: number,
	appearance: TerminalAppearance,
): {
	terminal: XTerm;
	fitAddon: FitAddon;
	serializeAddon: SerializeAddon;
} {
	const fitAddon = new FitAddon();
	const serializeAddon = new SerializeAddon();
	const terminal = new XTerm({
		cols,
		rows,
		cursorBlink: appearance.cursorBlink,
		fontFamily: appearance.fontFamily,
		fontSize: appearance.fontSize,
		lineHeight: appearance.lineHeight,
		letterSpacing: appearance.letterSpacing,
		fontWeight: appearance.fontWeight,
		minimumContrastRatio: appearance.minimumContrastRatio,
		// xterm takes this only before it opens, and the glass can come later.
		allowTransparency: true,
		theme: appearance.theme,
		allowProposedApi: true,
		scrollback: DEFAULT_TERMINAL_SCROLLBACK,
		macOptionIsMeta: false,
		macOptionClickForcesSelection: true,
		cursorStyle: appearance.cursorStyle,
		cursorInactiveStyle: "outline",
		vtExtensions: { kittyKeyboard: true },
		scrollbar: { showScrollbar: false },
	});
	terminal.loadAddon(fitAddon);
	terminal.loadAddon(serializeAddon);
	// Disarm TUI-only input modes (kitty keyboard / mouse / focus) leaked into a
	// live shell prompt by a TUI killed while attached (#4949). The parser
	// handlers are owned by the terminal and cleaned up on terminal.dispose().
	installInputModeReclaimer(terminal);
	installTerminalVersionReply(terminal);
	return { terminal, fitAddon, serializeAddon };
}

/**
 * Save buffer, size and position as one copy, reporting success. Eviction must
 * not proceed when the runtime could not be restored faithfully.
 */
export function tryPersistRuntimeState(
	runtime: TerminalRuntime,
	currentAt: number = Date.now(),
	anchor: SavedTerminalCopy["anchor"] = null,
	proven = false,
): boolean {
	try {
		for (const scrollback of SERIALIZE_SCROLLBACKS) {
			const buffer = runtime.serializeAddon.serialize({ scrollback });
			if (!fitsInCopy(buffer)) continue;
			return savedCopies.save(runtime.terminalId, {
				buffer,
				currentAt,
				anchor,
				proven,
				cols: runtime.lastCols,
				rows: runtime.lastRows,
			});
		}
	} catch {}
	return false;
}

/** Clear the saved copy even when no live runtime entry remains. */
export function clearPersistedRuntimeState(terminalId: string): void {
	savedCopies.remove(terminalId);
}

function hostIsVisible(container: HTMLDivElement | null): boolean {
	if (!container) return false;
	return container.clientWidth > 0 && container.clientHeight > 0;
}

/**
 * Fleet: puts a scrolled-up reader back on a line after a resize. xterm moves
 * its buffer then but not its scrollbar, and scrolls from the scrollbar, so one
 * step first makes the two agree.
 */
function returnReaderTo(terminal: XTerm, line: number): void {
	terminal.scrollLines(1);
	terminal.scrollToLine(line);
}

function measureAndResize(
	runtime: TerminalRuntime,
	onResize?: () => void,
	options: { forceNotify?: boolean } = {},
): void {
	if (!hostIsVisible(runtime.container)) return;
	const { terminal } = runtime;

	runWhenParserIdle(runtime.gate, () => {
		if (!hostIsVisible(runtime.container)) return;

		const buffer = terminal.buffer.active;
		const wasPinnedToBottom = buffer.viewportY >= buffer.baseY;
		const savedViewportY = buffer.viewportY;
		const prevCols = terminal.cols;
		const prevRows = terminal.rows;

		runtime.fitAddon.fit();
		// With no cell size yet, as before the first render, fit() did nothing.
		const isFirstFit =
			!runtime.isMeasured && runtime.fitAddon.proposeDimensions() !== undefined;
		if (isFirstFit) runtime.isMeasured = true;
		runtime.lastCols = terminal.cols;
		runtime.lastRows = terminal.rows;

		if (wasPinnedToBottom) {
			terminal.scrollToBottom();
		} else {
			const targetY = Math.min(savedViewportY, terminal.buffer.active.baseY);
			if (terminal.buffer.active.viewportY !== targetY) {
				returnReaderTo(terminal, targetY);
			}
		}

		terminal.refresh(0, Math.max(0, terminal.rows - 1));

		if (
			options.forceNotify ||
			isFirstFit ||
			terminal.cols !== prevCols ||
			terminal.rows !== prevRows
		) {
			onResize?.();
		}
	});
}

function createResizeScheduler(
	runtime: TerminalRuntime,
	onResize?: () => void,
): {
	observe: ResizeObserverCallback;
	dispose: () => void;
} {
	let timeoutId: ReturnType<typeof setTimeout> | null = null;

	const dispose = () => {
		if (timeoutId !== null) {
			clearTimeout(timeoutId);
			timeoutId = null;
		}
	};

	const run = () => {
		timeoutId = null;
		// Notify unconditionally (VS Code parity): a reveal after a zero-size
		// hide re-sends PTY dims even when unchanged, resyncing a PTY resized
		// elsewhere meanwhile. Same-size re-sends are kernel no-ops.
		measureAndResize(runtime, onResize, { forceNotify: true });
	};

	const observe: ResizeObserverCallback = (entries) => {
		if (
			entries.some(
				(entry) =>
					entry.contentRect.width <= 0 || entry.contentRect.height <= 0,
			)
		) {
			dispose();
			return;
		}
		dispose();
		timeoutId = setTimeout(run, RESIZE_DEBOUNCE_MS);
	};

	return { observe, dispose };
}

export function createRuntime(
	terminalId: string,
	appearance: TerminalAppearance,
	options: {
		initialBuffer?: string;
		copy?: Pick<SavedTerminalCopy, "buffer" | "cols" | "rows"> | null;
	} = {},
): TerminalRuntime {
	const cols = options.copy?.cols ?? DEFAULT_COLS;
	const rows = options.copy?.rows ?? DEFAULT_ROWS;

	const { terminal, fitAddon, serializeAddon } = createTerminal(
		cols,
		rows,
		appearance,
	);

	const gate = createParserIdleGate();
	terminal.write = wrapWrite(gate, terminal.write.bind(terminal));

	const wrapper = document.createElement("div");
	wrapper.style.width = "100%";
	wrapper.style.height = "100%";
	applyTerminalFontFamilyCssVariable(wrapper, appearance.fontFamily);
	terminal.open(wrapper);

	installTerminalKeyEventHandler(terminal);
	installTerminalWheelEventHandler(terminal);
	const disposeCopyHandler = installTerminalCopyHandler(terminal);

	// Activate Unicode 11 widths (inside loadAddons) before restoring the buffer,
	// else CJK/emoji/ZWJ widths get baked wrong into the replay. (#3572)
	const addonsResult = loadAddons(terminal, {
		ligatures: appearance.ligatures,
	});
	let initialContent: TerminalRuntime["initialContent"] = "none";
	if (options.initialBuffer !== undefined) {
		terminal.write(options.initialBuffer);
		if (options.initialBuffer.length > 0) initialContent = "seeded";
	} else if (options.copy?.buffer) {
		terminal.write(options.copy.buffer);
		initialContent = "restored";
	}
	if (initialContent !== "none") {
		// SerializeAddon snapshots bake in whatever input-reporting modes were
		// active at capture (?1002/?1003 mouse tracking, ?1h app cursor, …).
		// Replaying them arms this fresh xterm before it has seen a single
		// prompt marker, so the reclaimer above brands them shell-owned and can
		// never reclaim them if the TUI turns out to be dead. Reset them now:
		// the attach preamble re-asserts the session's real modes moments
		// later, so a live TUI loses nothing.
		terminal.write(FRESH_SHELL_INPUT_MODE_RESET);
	}

	const runtime: TerminalRuntime = {
		terminalId,
		terminal,
		fitAddon,
		serializeAddon,
		searchAddon: addonsResult.searchAddon,
		progressAddon: addonsResult.progressAddon,
		wrapper,
		container: null,
		gate,
		resizeObserver: null,
		_disposeResizeObserver: null,
		lastCols: cols,
		lastRows: rows,
		initialCols: cols,
		isMeasured: false,
		_disposeAddons: addonsResult.dispose,
		_setLigaturesEnabled: addonsResult.setLigaturesEnabled,
		ligaturesEnabled: appearance.ligatures,
		cursorBlink: appearance.cursorBlink,
		cursorStill: false,
		_disposeImagePasteFallback: null,
		_disposeCopyHandler: disposeCopyHandler,
		imagePasteOverride: null,
		initialContent,
	};
	runtime._disposeImagePasteFallback = installImagePasteFallback(
		terminal,
		wrapper,
		() => runtime.imagePasteOverride,
	);

	return runtime;
}

export function attachToContainer(
	runtime: TerminalRuntime,
	container: HTMLDivElement,
	onResize?: () => void,
	options: { focus?: boolean } = {},
) {
	// If we're already attached to this exact container, do nothing. Prevents
	// redundant refresh/fit from transient remounts during provider key
	// churn — VSCode setVisible() is idempotent for the same host element.
	const sameContainer =
		runtime.container === container &&
		runtime.wrapper.parentElement === container;
	if (sameContainer && runtime.resizeObserver) {
		return;
	}

	runtime.container = container;
	container.appendChild(runtime.wrapper);
	const stillAttached = () =>
		runtime.container === container &&
		runtime.wrapper.parentElement === container;
	// The rest of a pane switch is still writing the DOM; measuring now would
	// lay the whole page out once per terminal.
	requestAnimationFrame(() => {
		if (!stillAttached()) return;
		measureAndResize(runtime, onResize);
		if (options.focus !== false) runtime.terminal.focus();
	});
	scheduleFontSettleRefit(
		runtime.terminal,
		() => hostIsVisible(runtime.container),
		() => measureAndResize(runtime, onResize),
	);

	runtime._disposeResizeObserver?.();
	runtime._disposeResizeObserver = null;
	runtime.resizeObserver?.disconnect();
	const scheduler = createResizeScheduler(runtime, onResize);
	const observer = new ResizeObserver(scheduler.observe);
	observer.observe(container);
	runtime.resizeObserver = observer;
	runtime._disposeResizeObserver = scheduler.dispose;
}

/** Returns whether the buffer snapshot was persisted, so callers can keep
 * paired state (the seq anchor) coherent with it. */
export function detachFromContainer(runtime: TerminalRuntime): void {
	runtime._disposeResizeObserver?.();
	runtime._disposeResizeObserver = null;
	runtime.resizeObserver?.disconnect();
	runtime.resizeObserver = null;
	cancelParserIdleWork(runtime.gate);
	// Park instead of .remove() so xterm survives the React unmount —
	// see getTerminalParkingContainer.
	getTerminalParkingContainer().appendChild(runtime.wrapper);
	runtime.container = null;
}

export function updateRuntimeAppearance(
	runtime: TerminalRuntime,
	appearance: TerminalAppearance,
	onResize?: () => void,
) {
	const { terminal } = runtime;
	terminal.options.theme = appearance.theme;

	const measurementsChanged = terminalMeasurementsChanged(runtime, appearance);
	runtime._setLigaturesEnabled?.(appearance.ligatures);
	runtime.ligaturesEnabled = appearance.ligatures;

	if (measurementsChanged) {
		applyTerminalFontFamilyCssVariable(runtime.wrapper, appearance.fontFamily);
		terminal.options.fontFamily = appearance.fontFamily;
		terminal.options.fontSize = appearance.fontSize;
		terminal.options.lineHeight = appearance.lineHeight;
		terminal.options.letterSpacing = appearance.letterSpacing;
		terminal.options.fontWeight = appearance.fontWeight;
		measureAndResize(runtime, onResize, { forceNotify: true });
		// The freshly-selected font may still be loading — schedule a follow-up
		// refit once it resolves so dimensions track the rendered glyphs.
		scheduleFontSettleRefit(
			runtime.terminal,
			() => hostIsVisible(runtime.container),
			() => measureAndResize(runtime, onResize),
		);
	}

	terminal.options.minimumContrastRatio = appearance.minimumContrastRatio;
	terminal.options.cursorStyle = appearance.cursorStyle;
	runtime.cursorBlink = appearance.cursorBlink;
	terminal.options.cursorBlink = appearance.cursorBlink && !runtime.cursorStill;
	if (!measurementsChanged) {
		terminal.refresh(0, Math.max(0, terminal.rows - 1));
	}
}

export function setCursorStill(runtime: TerminalRuntime, still: boolean) {
	if (runtime.cursorStill === still) return;
	runtime.cursorStill = still;
	runtime.terminal.options.cursorBlink = runtime.cursorBlink && !still;
}

export function terminalMeasurementsChanged(
	runtime: Pick<TerminalRuntime, "terminal" | "ligaturesEnabled">,
	appearance: TerminalAppearance,
): boolean {
	const { terminal } = runtime;
	return (
		terminal.options.fontFamily !== appearance.fontFamily ||
		terminal.options.fontSize !== appearance.fontSize ||
		terminal.options.lineHeight !== appearance.lineHeight ||
		terminal.options.letterSpacing !== appearance.letterSpacing ||
		terminal.options.fontWeight !== appearance.fontWeight ||
		runtime.ligaturesEnabled !== appearance.ligatures
	);
}

export function disposeRuntime(
	runtime: TerminalRuntime,
	options: {
		persistedState?: "clear" | "preserve";
	} = {},
) {
	const persistedState = options.persistedState ?? "clear";
	runtime._disposeImagePasteFallback?.();
	runtime._disposeImagePasteFallback = null;
	runtime._disposeCopyHandler?.();
	runtime._disposeCopyHandler = null;
	runtime._disposeAddons?.();
	runtime._disposeAddons = null;
	runtime._setLigaturesEnabled = null;
	runtime._disposeResizeObserver?.();
	runtime._disposeResizeObserver = null;
	runtime.resizeObserver?.disconnect();
	runtime.resizeObserver = null;
	cancelParserIdleWork(runtime.gate);
	runtime.container = null;
	runtime.wrapper.remove();
	runtime.terminal.dispose();
	if (persistedState === "clear") {
		clearPersistedRuntimeState(runtime.terminalId);
	}
}
