import { afterAll, afterEach, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { type SentMessage, sentMessage } from "../../../../utils/terminalChat";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
const { cleanup, renderHook } = await import("@testing-library/react");
const { useQueuedMessage } = await import("./useQueuedMessage");

afterEach(cleanup);
afterAll(async () => {
	if (!alreadyRegistered) await GlobalRegistrator.unregister();
});

const text = "Do I have her number?";
const sentNow = (id: string, before: SentMessage[] = []): SentMessage => ({
	...sentMessage(before, text, undefined, {
		isWorking: false,
		now: Date.now(),
	}),
	id,
});
const waits = (sent: SentMessage[], id: string) =>
	renderHook(() =>
		useQueuedMessage(
			{ text, status: "waiting" },
			{
				handedOver: { id, text },
				sent,
				snapshot: undefined,
				isWorking: false,
				onSent: () => {},
			},
		),
	).result.current;

test("one the user just sent is not an earlier one with its words", () => {
	expect(waits([sentNow("own")], "own")).toMatchObject({
		id: "own",
		before: 0,
	});
});

test("an earlier one with its words still is", () => {
	const earlier = sentNow("earlier");
	expect(waits([earlier, sentNow("own", [earlier])], "own")).toMatchObject({
		id: "own",
		before: 1,
	});
});
