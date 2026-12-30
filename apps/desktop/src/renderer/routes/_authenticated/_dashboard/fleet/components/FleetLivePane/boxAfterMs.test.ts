import { expect, test } from "bun:test";
import { boxAfterMs } from "./boxAfterMs";

test("only a chat on a connected Mac waits longer for the message box", () => {
	const away = boxAfterMs({ isConnected: false, showsChat: true });
	expect(boxAfterMs({ isConnected: true, showsChat: true })).toBeGreaterThan(
		away,
	);
	expect(boxAfterMs({ isConnected: true, showsChat: false })).toBe(away);
	expect(boxAfterMs({ isConnected: false, showsChat: false })).toBe(away);
});
