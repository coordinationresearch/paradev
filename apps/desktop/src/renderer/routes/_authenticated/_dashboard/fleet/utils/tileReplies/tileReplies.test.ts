import { beforeEach, describe, expect, test } from "bun:test";
import { useTileRepliesStore } from "./tileReplies";

const { write, submit } = useTileRepliesStore.getState();
const reply = () => useTileRepliesStore.getState().replies.s;

describe("tile replies", () => {
	beforeEach(() => useTileRepliesStore.setState({ replies: {} }));

	test("a reply on its way can't be sent again, and clears once it's sent", async () => {
		const sent: string[] = [];
		let arrive = () => {};
		const send = (text: string) => {
			sent.push(text);
			return new Promise<void>((resolve) => {
				arrive = resolve;
			});
		};
		write("s", "Ship it");
		const first = submit("s", send);
		await submit("s", send);
		expect(sent).toEqual(["Ship it"]);
		expect(reply()).toEqual({ text: "Ship it", status: "sending" });
		arrive();
		await first;
		expect(reply()).toEqual({ text: "", status: "sent" });
	});

	test("a reply that didn't arrive is still there to send", async () => {
		write("s", "Ship it");
		await submit("s", () => Promise.reject(new Error("host is away")));
		expect(reply()).toEqual({ text: "Ship it", status: "writing" });
	});
});
