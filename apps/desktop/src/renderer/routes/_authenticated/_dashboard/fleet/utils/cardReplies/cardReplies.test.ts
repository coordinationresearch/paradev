import { afterEach, beforeEach, expect, jest, mock, test } from "bun:test";
import { SENT_MS, UNDO_MS, useCardRepliesStore } from "./cardReplies";

const store = () => useCardRepliesStore.getState();
const reply = () => store().replies.w;
const settle = async () => {
	for (let turn = 0; turn < 5; turn++) await Promise.resolve();
};

beforeEach(() => {
	jest.useFakeTimers();
	useCardRepliesStore.setState({ replies: {} });
});
afterEach(() => {
	jest.useRealTimers();
});

test("a Yes goes once, after its 3 seconds", async () => {
	const send = mock(async () => {});
	store().countDown("w", 1, "Yes", send);
	store().countDown("w", 1, "Yes", send);
	jest.advanceTimersByTime(UNDO_MS - 1);
	expect(send).not.toHaveBeenCalled();
	jest.advanceTimersByTime(1);
	await settle();
	expect(send).toHaveBeenCalledTimes(1);
	expect(reply()).toMatchObject({ status: "sent", sending: "Yes", at: 1 });
});

test("Undo sends nothing and keeps what the user typed", () => {
	const send = mock(async () => {});
	store().write("w", 1, "no, wait");
	store().countDown("w", 1, "Yes", send);
	store().undo("w");
	jest.advanceTimersByTime(UNDO_MS * 2);
	expect(send).not.toHaveBeenCalled();
	expect(reply()).toMatchObject({ status: "idle", draft: "no, wait" });
});

test("a typed answer waits for no Undo, and stays when it can't be sent", async () => {
	store().write("w", 1, "2 no");
	await store().submit("w", 1, async () => {
		throw new Error("No agent is open in this session");
	});
	expect(reply()).toMatchObject({ status: "idle", draft: "2 no" });
	const send = mock(async () => {});
	await store().submit("w", 1, send);
	expect(send).toHaveBeenCalledWith("2 no");
	expect(reply()).toMatchObject({ status: "sent", draft: "" });
});

test("words typed while a Yes is on its way stay the user's draft", async () => {
	store().countDown("w", 1, "Yes", async () => {});
	store().write("w", 1, "and one more thing");
	jest.advanceTimersByTime(UNDO_MS);
	await settle();
	expect(reply()).toMatchObject({
		status: "sent",
		draft: "and one more thing",
	});
});

test("a session that says nothing new can be answered again", async () => {
	const send = mock(async () => {});
	store().countDown("w", 1, "Yes", send);
	jest.advanceTimersByTime(UNDO_MS);
	await settle();
	expect(reply().status).toBe("sent");
	jest.advanceTimersByTime(SENT_MS);
	expect(reply().status).toBe("idle");
});
