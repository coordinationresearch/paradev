import { expect, test } from "bun:test";
import { heldNotice } from "./heldNotice";

const held = { status: "held", why: "refused", changedAt: 5 } as const;
const open = { archivedAt: null, isTerminalGone: false };

test("archiving its session ends the notice, but one held later still shows", () => {
	expect(heldNotice(held, { ...open, archivedAt: 6 })).toBe("over");
	expect(heldNotice(held, { ...open, archivedAt: 4 })).toBe("open");
});

test("a terminal that is gone has no box to open", () => {
	expect(heldNotice(held, open)).toBe("open");
	expect(heldNotice(held, { ...open, isTerminalGone: true })).toBe("copy");
	expect(heldNotice({ ...held, why: "closed" }, open)).toBe("copy");
});

test("one the user closed, or that isn't held, says nothing", () => {
	expect(heldNotice({ ...held, isNoticed: true }, open)).toBe("none");
	expect(heldNotice({ ...held, status: "waiting" }, open)).toBe("none");
});
