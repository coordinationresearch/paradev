import { expect, test } from "bun:test";
import { terminalQueryColors } from "../terminal-query-colors";
import { clearTerminalAppearance, resolveTerminalAppearance } from "./index";

const over = (background: string, glass: "dark" | "light") => {
	const solid = resolveTerminalAppearance({ background });
	return { solid, clear: clearTerminalAppearance(solid, glass) };
};

test("a clear terminal tints with its own color and still tells programs it", () => {
	for (const [background, hex] of [
		["#151110", "#151110"],
		["#123", "#112233"],
	] as const) {
		const { solid, clear } = over(background, "dark");
		expect(clear.background).toBe("transparent");
		expect(clear.theme.background).toBe(`${hex}00`);
		expect(clear.veil).toContain(hex);
		expect(clear.theme.cursorAccent).toBe(hex);
		expect(terminalQueryColors(clear.theme)).toEqual(
			terminalQueryColors(solid.theme),
		);
	}
});

test("a terminal of the other theme stays solid", () => {
	for (const { solid, clear } of [
		over("#ffffff", "dark"),
		over("#00bb00", "dark"),
		over("#151110", "light"),
	]) {
		expect(clear).toBe(solid);
	}
});
