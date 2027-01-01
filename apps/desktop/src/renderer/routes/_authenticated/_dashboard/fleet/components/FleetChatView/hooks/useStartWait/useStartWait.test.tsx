import { afterAll, afterEach, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
const { cleanup, renderHook } = await import("@testing-library/react");
const { useStartWait } = await import("./useStartWait");

afterEach(cleanup);
afterAll(async () => {
	if (!alreadyRegistered) await GlobalRegistrator.unregister();
});

test("a message waits for the agent to start, and goes at once after that", async () => {
	const { result, rerender } = renderHook(
		({ hasStarted }) => useStartWait(hasStarted, 60_000),
		{ initialProps: { hasStarted: false } },
	);
	const waits = result.current();
	rerender({ hasStarted: true });
	expect(await waits).toBe(true);
	expect(await result.current()).toBe(true);
});

test("it stops waiting for an agent that never starts", async () => {
	const { result } = renderHook(() => useStartWait(false, 5));
	expect(await result.current()).toBe(false);
});
