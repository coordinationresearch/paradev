import { expect, test } from "bun:test";
import { takeSendTurn } from "./sendTurns";

test("a message waits for every one before it in its terminal, also when a middle one ends first", async () => {
	const sent: string[] = [];
	const pictures = takeSendTurn("t1");
	const failed = takeSendTurn("t1");
	const words = takeSendTurn("t1");
	const last = words.comes.then(() => sent.push("words"));
	failed.end();
	const other = takeSendTurn("t2");
	await other.comes;
	other.end();
	await Bun.sleep(1);
	expect(sent).toEqual([]);

	await pictures.comes;
	sent.push("pictures");
	pictures.end();
	await last;
	expect(sent).toEqual(["pictures", "words"]);
	words.end();
});
