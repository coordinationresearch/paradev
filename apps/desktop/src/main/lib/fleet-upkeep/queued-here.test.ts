import { describe, expect, test } from "bun:test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PageFrame } from "../fleet-pages/fleet-pages";
import {
	historyOf,
	PAGE,
	PATHS,
	publish,
	publishUrl,
	queuedReceipt,
	readiness,
	refusal,
	until,
	useStandIn,
	WORKSPACE,
} from "../fleet-pages/stand-in.test-support";
import { FleetUpkeepFiles } from "./fleet-upkeep-service";
import { PRIVATE_REQUESTS } from "./private-requests";

const NOW = 1_798_000_000;
const named = { page: PAGE, publish: publish(3), at: NOW - 5 };
const claim = { workspaceId: WORKSPACE, ...named };

describe.each(PATHS)("a page made on this Mac, by %s", (path) => {
	const standIn = useStandIn(path);

	test.each([
		["queued", {}, null],
		["queued", {}, "2026-12-23T11:00:00Z"],
		["loading", { title: "Invented plan" }, null],
		["loading", { title: "Invented plan" }, "2026-12-23T11:00:00Z"],
	])("opens from its %s request while the other Mac is away (%j, confirmed %s)", async (_, title, confirmed_at) => {
		standIn().answerWith({
			readiness: readiness({
				confirmed_at,
				age: confirmed_at && 90_000,
				copy: { code: "unreachable", pages: [] },
			}),
			history: historyOf(0, [3]),
			[`open ${publish(3)}`]: queuedReceipt(3),
			sync: refusal("unreachable"),
			"hangs sync": true,
		});
		const pages = standIn().pages();
		const isPulling = path === "serve";
		if (isPulling) {
			void pages.sync();
			await until(() => standIn().asked("sync") === 1);
		}

		const dir = join(standIn().dir, "upkeep");
		mkdirSync(join(dir, PRIVATE_REQUESTS), { recursive: true });
		writeFileSync(
			join(dir, PRIVATE_REQUESTS, `${WORKSPACE}.json`),
			JSON.stringify({
				contract: 1,
				kind: "private-page",
				workspace: WORKSPACE,
				...named,
				...title,
			}),
		);
		let now = NOW;
		const files = new FleetUpkeepFiles({
			dir,
			privatePages: pages,
			onQuit: () => {},
			startedAt: async () => "Wed Dec 23 12:00:00 2026",
			nowS: () => now,
		});
		files.currentRules();
		await Bun.sleep(0);
		expect(await files.claim(claim)).toBe(true);

		const frame: PageFrame = {
			url: publishUrl(3),
			executeJavaScript: async () => "http:",
		};
		const owner = {
			id: 1,
			url: "file:///Applications/App.app/index.html#/",
			frames: () => [frame],
		};
		const opened = await pages.open(owner, {
			workspaceId: WORKSPACE,
			page: PAGE,
			publish: publish(3),
			paneId: "pane-1",
		});
		if (!opened.ok) throw new Error(opened.code);
		expect(opened.value.view).toMatchObject({
			revision: null,
			publish: publish(3),
			url: publishUrl(3),
		});
		expect(await pages.loaded(owner.id, opened.value.view.id)).toBe(true);

		const shown = () =>
			JSON.parse(readFileSync(join(dir, "shown.json"), "utf8")).private;
		files.addSubscriber(1);
		now += 3;
		files.addSubscriber(1);
		await until(() => shown()[WORKSPACE].state === "opened");
		expect(shown()).toEqual({ [WORKSPACE]: { ...named, state: "opened" } });
		expect(standIn().asked("sync")).toBe(isPulling ? 1 : 0);
	});
});
