import { expect, test } from "bun:test";
import { addTypedKeys, describeKeys, inputKind } from "./terminal-typed-keys";

test.each([
	["a", true, "keys"],
	["\x1b]", true, "keys"],
	["\x1b[1;9R", true, "keys"],
	["\x1b[12;4R", false, "reply"],
	["\x1b[?62;4c", false, "reply"],
	["\x1b[?1u", false, "reply"],
	["\x1b]11;rgb:0000/0000/0000\x1b\\", false, "reply"],
	["\x1b[57441;2u", false, "report"],
	["\x1b[I", false, "report"],
	["\x1b[<0;10;5M", true, "report"],
])("%j typed %p is %s", (data, isTyped, kind) => {
	expect(inputKind(data, isTyped)).toBe(kind as ReturnType<typeof inputKind>);
});

test.each([
	["yes\r", "yes⏎"],
	["\x1b[A\x1b[B\x1bOC\x7f", "↑↓→⌫"],
	["\x03", "⌃C"],
	["\x1b[99;5u\x1b[13;2u", "⌃C⏎"],
	["\x1b[200~pasted\x1b[201~", "pasted"],
	["\x1b[9999999u", "•"],
])("%j shows as %s", (data, shown) => {
	expect(describeKeys({ data, secret: false })).toBe(shown);
});

test("a paste over the limit is cut and still ends", () => {
	const terminal = {
		rows: 0,
		buffer: {
			active: { cursorX: 0, cursorY: 0, baseY: 0, getLine: () => null },
		},
	} as unknown as Parameters<typeof addTypedKeys>[2];
	const paste = `\x1b[200~${"a".repeat(9_000)}\x1b[201~`;
	const typed = addTypedKeys(null, paste, terminal);
	expect(typed.cut).toBe(true);
	expect(typed.data.startsWith("\x1b[200~a")).toBe(true);
	expect(typed.data.endsWith("a\x1b[201~")).toBe(true);
});

test("a password shows as dots, and long text by its end", () => {
	expect(describeKeys({ data: "hunter2\r", secret: true })).toBe("•••••••⏎");
	expect(describeKeys({ data: `${"a".repeat(60)}b`, secret: false })).toBe(
		`…${"a".repeat(39)}b`,
	);
});
