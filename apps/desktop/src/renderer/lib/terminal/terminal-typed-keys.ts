import type { IDisposable, Terminal } from "@xterm/xterm";

const MAX_CHARS = 8_192;
const ESC = "\x1b";

/** Keys typed while the terminal shows its saved copy. They wait for the live session. */
export interface TypedKeys {
	data: string;
	/** Some keys came after the limit and were not kept. */
	cut: boolean;
	/** What the screen said when the first key was typed. */
	screen: string;
	/** The prompt looks like it asks for a password. */
	secret: boolean;
	/** The pane was left since, so the keys may answer something forgotten. */
	left: boolean;
}

// Focus and mouse reports, which describe the screen on show. One turn of the
// wheel sends several at once.
const REPORT = new RegExp(
	`^(?:${ESC}\\[[IO]|${ESC}\\[<[\\d;]+[Mm]|${ESC}\\[M[\\s\\S]{3})+$`,
);
// A modifier key alone, in the kitty protocol. xterm doesn't call it typed.
const BARE_MODIFIER = new RegExp(`^${ESC}\\[[\\d;:]+u$`);

interface XtermCore {
	_core?: {
		coreService?: { onUserInput?: (listener: () => void) => IDisposable };
	};
}

/**
 * Tells what the user typed from what xterm answers by itself. The bytes can't:
 * Alt+] starts like a color reply. xterm says so just before it sends typed
 * input. Without that event all of it counts as typed, so nothing goes early.
 */
export function onTerminalInput(
	terminal: Terminal,
	listener: (data: string, isTyped: boolean) => void,
): IDisposable {
	const onUserInput = (terminal as unknown as XtermCore)._core?.coreService
		?.onUserInput;
	let isTyped = !onUserInput;
	const user = onUserInput?.(() => {
		isTyped = true;
	});
	const input = terminal.onData((data) => {
		const wasTyped = isTyped;
		isTyped = !onUserInput;
		listener(data, wasTyped);
	});
	return {
		dispose() {
			user?.dispose();
			input.dispose();
		},
	};
}

export function inputKind(
	data: string,
	isTyped: boolean,
): "keys" | "reply" | "report" {
	if (REPORT.test(data)) return "report";
	if (isTyped) return "keys";
	return BARE_MODIFIER.test(data) ? "report" : "reply";
}

const PASTES = new RegExp(`${ESC}\\[200~[\\s\\S]*?(?:${ESC}\\[201~|$)`, "g");
// Return, plain or in the kitty protocol. ESC before it is ⇧Return or ⌘Return, which add a line.
const RETURN = new RegExp(`(?<!${ESC})\\r|${ESC}\\[13(?:;1(?::[12])?)?u`);
const ENDS_IN_RETURN = new RegExp(`(?:${RETURN.source})$`);

/** Whether typed input holds a Return the user pressed, not one inside a paste. */
export function pressesReturn(data: string): boolean {
	return RETURN.test(data.replace(PASTES, ""));
}

const RELEASE = new RegExp(`^(?:${ESC}\\[[\\d;]*:3[A-Za-z~])+$`);

/** Whether it only lets keys go, which Codex asks to hear in the kitty protocol. */
export const isRelease = (data: string) => RELEASE.test(data);

// Plain, or in the kitty protocol.
const CTRL_C = new RegExp(`^(?:${String.fromCharCode(3)}|${ESC}\\[99;5u)$`);
const ESCAPE = new RegExp(`^${ESC}(?:\\[27(?:;1)?u)?$`);

/** The keys that stop an agent, when the input is one of them alone. */
export function interruptOf(data: string): "ctrl-c" | "escape" | null {
	if (CTRL_C.test(data)) return "ctrl-c";
	return ESCAPE.test(data) ? "escape" : null;
}

/** Where the cursor is, then the text: a key can mean something else in another field. */
export function screenText(terminal: Terminal): string {
	const buffer = terminal.buffer.active;
	const lines = [`${buffer.cursorY};${buffer.cursorX}`];
	for (let row = 0; row < terminal.rows; row++) {
		lines.push(
			buffer.getLine(buffer.baseY + row)?.translateToString(true) ?? "",
		);
	}
	return lines.join("\n").trimEnd();
}

export function asksForSecret(terminal: Terminal): boolean {
	const buffer = terminal.buffer.active;
	const line = buffer
		.getLine(buffer.baseY + buffer.cursorY)
		?.translateToString(true);
	return /pass(?:word|phrase|code)|\bPIN\b/i.test(line ?? "");
}

const PASTE_START = `${ESC}[200~`;
const PASTE_END = `${ESC}[201~`;

/** Only a paste is this long. Without its end, later keys would join it. */
function cutPaste(data: string): string {
	const kept = data.slice(0, MAX_CHARS).replace(/[\uD800-\uDBFF]$/, "");
	return data.startsWith(PASTE_START) ? kept + PASTE_END : kept;
}

export function addTypedKeys(
	typed: TypedKeys | null,
	data: string,
	terminal: Terminal,
): TypedKeys {
	if (!typed) {
		return {
			data: data.length > MAX_CHARS ? cutPaste(data) : data,
			cut: data.length > MAX_CHARS,
			screen: screenText(terminal),
			secret: asksForSecret(terminal),
			left: false,
		};
	}
	// Whole keys only: half a sequence would type its tail as text.
	if (typed.cut || typed.data.length + data.length > MAX_CHARS) {
		return { ...typed, cut: true };
	}
	return { ...typed, data: typed.data + data };
}

const WORD_ERASE = `${ESC}\x7f`;
const NAMED: Record<string, string> = {
	"\r": "⏎",
	"\n": "⏎",
	"\t": "⇥",
	"\x7f": "⌫",
	"\b": "⌫",
	[ESC]: "⎋",
	[WORD_ERASE]: "⌥⌫",
};
const FINAL: Record<string, string> = {
	A: "↑",
	B: "↓",
	C: "→",
	D: "←",
	H: "↖",
	F: "↘",
	Z: "⇤",
};
const TOKEN = new RegExp(
	`${ESC}\\[20[01]~|${ESC}(?:\\[|O)[\\d;:]*[A-Za-z~]|${WORD_ERASE}|[\\s\\S]`,
	"gu",
);

function nameKey(token: string): string {
	if (token === PASTE_START || token === PASTE_END) return "";
	if (NAMED[token]) return NAMED[token];
	if (token.length > 1 && token.startsWith(ESC)) {
		const code = /^\[(\d+)(?:;(\d+))?u$/.exec(token.slice(1));
		if (!code) return FINAL[token.at(-1) ?? ""] ?? "•";
		const point = Number(code[1]);
		if (point > 0x10ffff) return "•";
		const key = String.fromCodePoint(point);
		const ctrl = ((Number(code[2] ?? 1) - 1) & 4) !== 0;
		return `${ctrl ? "⌃" : ""}${NAMED[key] ?? key.toUpperCase()}`;
	}
	const point = token.codePointAt(0) ?? 0;
	return point < 32 ? `⌃${String.fromCharCode(point + 64)}` : token;
}

const isText = (piece: string) => piece.length <= 2 && piece >= " ";

const isErase = (token: string) => token === "\x7f" || token === "\b";

/** As readline does: back over what isn't a word, then the word. */
function eraseWord(text: string[]): void {
	const isWord = (piece = "") => /[\p{L}\p{N}]/u.test(piece);
	while (text.length > 0 && !isWord(text.at(-1))) text.pop();
	while (text.length > 0 && isWord(text.at(-1))) text.pop();
}

/**
 * The text those keys would have written, for a box that can edit it. It sends
 * when a Return comes last: text after one was never sent. Other keys (arrows,
 * Escape) write nothing. Programs disagree on what a word is, so text after a
 * word erase waits for the user to read it.
 */
export function draftFromKeys(data: string): { text: string; sends: boolean } {
	const isDone = ENDS_IN_RETURN.test(data.replace(PASTES, "p"));
	let erasedWord = false;
	let isPaste = false;
	const text: string[] = [];
	for (const token of data.match(TOKEN) ?? []) {
		if (token === PASTE_START) isPaste = true;
		else if (token === PASTE_END) isPaste = false;
		else if (isErase(token)) text.pop();
		else if (token === WORD_ERASE) {
			eraseWord(text);
			erasedWord = true;
		} else if (token === "\r" || token === "\n") text.push("\n");
		else if (isPaste && token === "\t") text.push(token);
		else if (isText(token)) text.push(token);
	}
	const typed = text.join("");
	return {
		text: isDone ? typed.replace(/\n$/, "") : typed,
		sends: isDone && !erasedWord,
	};
}

const SHOWN_KEYS = 40;

/** "⌫⌫⌫⌫" as "⌫×4 ", since nobody counts them. */
function foldRuns(names: readonly string[]): string[] {
	const runs: { name: string; count: number; isKey: boolean }[] = [];
	for (const name of names) {
		const last = runs.at(-1);
		const isKey = isNamed.has(name);
		if (isKey && last?.name === name) last.count++;
		else runs.push({ name, count: 1, isKey });
	}
	return runs.flatMap(({ name, count, isKey }) =>
		isKey && count > 2 ? `${name}×${count} ` : Array(count).fill(name),
	);
}

const isNamed = new Set([...Object.values(NAMED), ...Object.values(FINAL)]);

/** The keys as the user would name them, newest last. All of them, since all get typed. */
export function describeKeys({
	data,
	secret,
}: Pick<TypedKeys, "data" | "secret">): string {
	const names = (data.match(TOKEN) ?? []).map(nameKey).filter(Boolean);
	const all = secret
		? names.map((name) => (name === "⏎" ? name : "•"))
		: foldRuns(names);
	const shown = all.slice(-SHOWN_KEYS);
	return `${all.length > shown.length ? "…" : ""}${shown.join("").trimEnd()}`;
}
