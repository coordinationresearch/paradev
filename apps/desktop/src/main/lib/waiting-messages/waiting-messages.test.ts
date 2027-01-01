import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { WaitingMessage } from "shared/types/waiting-messages";
import { WaitingMessages } from "./waiting-messages";

const target = {
	terminalId: "t",
	workspaceId: "w",
	hostId: "h",
	sessionId: "s",
};
let dir: string;
let path: string;
beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), "waiting-messages-"));
	path = join(dir, "waiting-messages.json");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

type Options = Omit<ConstructorParameters<typeof WaitingMessages>[0], "path">;
const open = (options: Options = {}) =>
	new WaitingMessages({ path, ...options });
const of = (messages: WaitingMessages) => messages.now().messages.t;
const fails = () => {
	throw new Error("disk full");
};

test("Return queues it, and an edit takes it back", () => {
	const messages = open();
	messages.submit(target, "one", 5);
	expect(of(messages)).toMatchObject({ status: "waiting", read: 5 });
	messages.write(target, "one more");
	expect(of(messages)).toMatchObject({ status: "writing", read: null });
	expect(messages.claim("t")).toBeNull();
	messages.write(target, "");
	expect(of(messages)).toBeUndefined();
});

test("blank text isn't queued", () => {
	const messages = open();
	messages.submit(target, " \n", 5);
	expect(of(messages)).toBeUndefined();
});

test("two windows get one claim, and nothing changes it after", () => {
	const messages = open();
	messages.submit(target, "one", 5);
	const claimed = messages.claim("t");
	expect(claimed?.text).toBe("one");
	expect(messages.claim("t")).toBeNull();
	messages.write(target, "two");
	messages.submit(target, "three", 9);
	messages.discard("t");
	expect<WaitingMessage | null | undefined>(of(messages)).toEqual(claimed);
});

test("one from the chat never replaces or joins another", () => {
	const statuses: Record<string, (messages: WaitingMessages) => void> = {
		writing: (messages) => messages.write(target, "one"),
		waiting: (messages) => messages.submit(target, "one", 5),
		sending: (messages) => messages.claim("t"),
	};
	const messages = open();
	expect(messages.queue({ ...target, terminalId: "u" }, "two", 6)).toBe(
		"queued",
	);
	for (const [status, make] of Object.entries(statuses)) {
		make(messages);
		expect(messages.queue(target, "two", 6)).toBe("behind");
		expect(of(messages)).toMatchObject({ status, text: "one" });
	}
});

test("one from the chat that can't be saved stays with the user", () => {
	open().submit({ ...target, terminalId: "u" }, "one", 5);
	const messages = open({ write: fails });
	expect(messages.queue(target, "two", 6)).toBe("unsaved");
	expect(of(messages)).toBeUndefined();
	expect(open().now().messages.u?.text).toBe("one");
});

test("nothing goes from here while the chat sends", () => {
	const messages = open();
	const turn = messages.takeTurn("t") ?? 0;
	expect(messages.takeTurn("t")).toBeNull();
	messages.queue(target, "one", 5);
	expect(messages.claim("t")).toBeNull();
	let changes = 0;
	messages.on("change", () => changes++);
	messages.endTurn("t", turn + 1);
	expect(messages.claim("t")).toBeNull();
	messages.endTurn("t", turn);
	expect(changes).toBe(1);
	expect(messages.takeTurn("t")).toBeNull();
	expect(messages.claim("t")?.text).toBe("one");
	expect(messages.takeTurn("t")).toBeNull();
});

test("a turn its window never ended runs out", async () => {
	const messages = open({ turnMs: 5 });
	messages.takeTurn("t");
	await Bun.sleep(30);
	expect(messages.takeTurn("t")).not.toBeNull();
});

test("one the user discards before the claim never goes", () => {
	const messages = open();
	messages.submit(target, "one", 5);
	messages.discard("t");
	expect(messages.claim("t")).toBeNull();
});

test("a sent one is gone, and a held one says why until the user sends it again", () => {
	const messages = open();
	messages.submit(target, "one", 5);
	let rev = messages.claim("t")?.rev ?? 0;
	messages.settle("t", rev, { status: "held", why: "refused", detail: "no" });
	expect(of(messages)).toMatchObject({ status: "held", detail: "no" });
	messages.submit(target, "one", 9);
	expect(of(messages)).not.toHaveProperty("why");
	expect(of(messages)).not.toHaveProperty("detail");
	rev = messages.claim("t")?.rev ?? 0;
	messages.settle("t", rev, { status: "sent" });
	expect(of(messages)).toBeUndefined();
	expect(open().now().messages).toEqual({});
});

test("a claim nobody settles is in doubt, and a late answer changes nothing", async () => {
	const messages = open({ claimMs: 5 });
	messages.submit(target, "one", 5);
	const rev = messages.claim("t")?.rev ?? 0;
	await Bun.sleep(30);
	expect(of(messages)).toMatchObject({ status: "held", why: "in-doubt" });
	messages.settle("t", rev, { status: "waiting" });
	expect(of(messages)?.status).toBe("held");
});

test("a restart keeps a waiting one, and leaves one on its way to the user", () => {
	const messages = open();
	messages.submit(target, "one", 5);
	messages.submit({ ...target, terminalId: "u" }, "two", "live");
	messages.claim("t");
	const next = open();
	expect(of(next)).toMatchObject({ status: "held", why: "in-doubt" });
	expect(next.now().messages.u).toMatchObject({ status: "waiting" });
	expect(next.claim("t")).toBeNull();
});

test("an edit that can't be saved never leaves the older text behind", () => {
	open().submit(target, "one", 5);
	const messages = open({ write: fails });
	messages.write(target, "two");
	expect(messages.now().isKept).toBe(false);
	expect(of(messages)?.text).toBe("two");
	expect(existsSync(path)).toBe(false);
	expect(open().now().messages).toEqual({});
});

test("opening them on a full disk deletes nothing", () => {
	open().submit(target, "one", 5);
	open({ write: fails });
	expect(of(open())?.text).toBe("one");
});

test("a claim the disk doesn't know of never sends", () => {
	open().submit(target, "one", 5);
	const messages = open({ write: fails, remove: fails });
	expect(messages.claim("t")).toBeNull();
	expect(of(messages)).toMatchObject({ status: "waiting", text: "one" });
});

test("an old notice doesn't discard what the user wrote since", () => {
	const messages = open();
	messages.submit(target, "one", null);
	const rev = of(messages)?.rev;
	messages.write(target, "two");
	messages.discard("t", rev);
	expect(of(messages)?.text).toBe("two");
	messages.discard("t", of(messages)?.rev);
	expect(of(messages)).toBeUndefined();
});

test("Edit gets the words only when it took the message out", () => {
	const messages = open();
	messages.submit(target, "one", 5);
	expect(messages.discard("t")).toBe("one");
	expect(messages.discard("t")).toBeNull();
	messages.submit(target, "two", 5);
	messages.claim("t");
	expect(messages.discard("t")).toBeNull();
	expect(of(messages)?.text).toBe("two");
});

test("Send again doesn't bring back one that another window sent or changed", () => {
	const messages = open();
	messages.submit(target, "one", 5);
	const rev = of(messages)?.rev;
	messages.write(target, "two");
	messages.submit(target, "one", 5, rev);
	expect(of(messages)?.text).toBe("two");
	messages.discard("t");
	messages.submit(target, "one", 5, rev);
	expect(of(messages)).toBeUndefined();
});

test("a sign-out leaves none, here or on disk", () => {
	const messages = open();
	messages.submit(target, "one", 5);
	const rev = messages.claim("t")?.rev ?? 0;
	messages.clear();
	messages.settle("t", rev, { status: "waiting" });
	expect(messages.now().messages).toEqual({});
	expect(open().now().messages).toEqual({});
});

test("a notice the user closed stays closed after a restart, until it's held again", () => {
	const messages = open();
	const hold = () => {
		messages.submit(target, "one", 5);
		const rev = messages.claim("t")?.rev ?? 0;
		messages.settle("t", rev, { status: "held", why: "refused" });
		return of(messages)?.rev ?? 0;
	};
	const rev = hold();
	messages.markNoticed("t", rev - 1);
	expect(of(messages)?.isNoticed).toBeUndefined();
	messages.markNoticed("t", rev);
	expect(of(open())).toMatchObject({ text: "one", rev, isNoticed: true });
	hold();
	expect(of(messages)?.isNoticed).toBeUndefined();
});

test("closing a notice on a full disk loses no words", () => {
	open().submit(target, "one", 5);
	open().claim("t");
	// Loading one that was going out saves it as held.
	open();
	const messages = open({ write: fails });
	messages.markNoticed("t", of(messages)?.rev ?? 0);
	expect(of(messages)?.isNoticed).toBe(true);
	expect(of(open())?.text).toBe("one");
});
