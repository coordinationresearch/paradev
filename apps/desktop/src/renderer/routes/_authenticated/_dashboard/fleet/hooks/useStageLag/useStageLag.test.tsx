import { afterAll, afterEach, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
const { act, cleanup, renderHook } = await import("@testing-library/react");
const { useStageLag } = await import("./useStageLag");

afterEach(cleanup);
afterAll(async () => {
	if (!alreadyRegistered) await GlobalRegistrator.unregister();
});

const open = (sentAt: number | null, isFinished: boolean) =>
	renderHook(
		(now: { sentAt: number | null; isFinished: boolean }) =>
			useStageLag(now.sentAt, now.isFinished),
		{ initialProps: { sentAt, isFinished } },
	);

test("a session the user hasn't written to has the stage it shows", () => {
	expect(open(null, true).result.current).toBe(false);
});

test("Done is old from the user's message until the session has run", () => {
	const { result, rerender } = open(null, true);
	const sentAt = Date.now() - 6_000;
	rerender({ sentAt, isFinished: true });
	expect(result.current).toBe(true);
	rerender({ sentAt, isFinished: false });
	rerender({ sentAt, isFinished: true });
	expect(result.current).toBe(false);
});

test("a second message makes it old again", () => {
	const sentAt = Date.now();
	const { result, rerender } = open(sentAt, false);
	rerender({ sentAt, isFinished: true });
	expect(result.current).toBe(false);
	rerender({ sentAt: sentAt + 1, isFinished: true });
	expect(result.current).toBe(true);
});

test("a turn that ends in the stage it began in stops waiting", async () => {
	const { result } = open(Date.now() - 14_900, true);
	expect(result.current).toBe(true);
	await act(() => new Promise((done) => setTimeout(done, 200)));
	expect(result.current).toBe(false);
});
