import { expect, test } from "bun:test";
import { createPacedRefresh, readLineage } from "./lineageSource";

const answering = (snapshot: () => Promise<never>) =>
	readLineage({
		fleetLineage: { snapshot: { query: snapshot } },
		terminalAgents: { list: { query: async () => [] } },
	});

test("a host too old for lineage answers with its live agents, and any other failure stands", async () => {
	expect(
		await answering(async () => {
			throw new Error('No procedure found on path "fleetLineage.snapshot"');
		}),
	).toEqual({ rows: [], agents: [], resumed: [] });
	await expect(
		answering(async () => {
			throw new Error("relay dropped");
		}),
	).rejects.toThrow("relay dropped");
});

test("a burst of events is one refresh at once and one after the rest, even when the first fails", async () => {
	let refreshes = 0;
	const rests: (() => void)[] = [];
	const paced = createPacedRefresh(
		async () => {
			refreshes++;
			throw new Error("relay dropped");
		},
		() => new Promise<void>((rested) => rests.push(rested)),
	);
	const settled = paced.request();
	for (let event = 0; event < 20; event++) void paced.request();
	await Bun.sleep(0);
	expect(refreshes).toBe(1);
	rests.shift()?.();
	await Bun.sleep(0);
	expect(refreshes).toBe(2);
	rests.shift()?.();
	await settled;
	expect(refreshes).toBe(2);
});
