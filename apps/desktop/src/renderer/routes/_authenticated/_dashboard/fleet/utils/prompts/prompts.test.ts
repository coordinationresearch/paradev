import { expect, test } from "bun:test";
import { type Prompt, promptAfter } from "./prompts";

const isEmptyAfter = (...keys: string[]) =>
	keys.reduce<Prompt | undefined>(promptAfter, undefined)?.isEmpty;

test.each([
	["a Return", ["\r"]],
	["a prompt the user sent", ["Fix the icon", "\r"]],
	["a prompt sent in one go", ["Fix the icon\r"]],
	["one from the history that the user sent", ["\x1b[A", "\r"]],
	["a paste the user sent", ["\x1b[200~one\rtwo\x1b[201~", "\r"]],
	[
		"a Return in the kitty protocol, and its release",
		["\x1b[13u", "\x1b[13;1:3u"],
	],
	["two ⌃C", ["Fix the", "\x03", "\x03"]],
	["a second Return after a file's name", ["Read @ico", "\r", "\r"]],
])("the prompt is empty after %s", (_, keys) => {
	expect(isEmptyAfter(...keys)).toBe(true);
});

test.each([
	["text", ["Fix the"]],
	["Up", ["\x1b[A"]],
	["Up in application mode", ["\x1bOA"]],
	["⌃P", ["\x10"]],
	["Tab, which takes a suggestion", ["\t"]],
	["Escape, which can bring a prompt back", ["\x1b"]],
	["a paste with a Return in it", ["\x1b[200~one\r\x1b[201~"]],
	["⌥↩", ["\x1b\r"]],
	["text after a Return", ["one\rtwo"]],
	["a Return that picks a file", ["Read @ico", "\r"]],
	["a Return after a backslash", ["one\\", "\r"]],
	["one ⌃C, which may only stop the agent", ["Fix the", "\x03"]],
	["⌃C, a key, and ⌃C", ["\x03", "a", "\x03"]],
])("the prompt may have text after %s", (_, keys) => {
	expect(isEmptyAfter("\r", ...keys)).toBe(false);
});
