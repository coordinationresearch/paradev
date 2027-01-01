import { afterEach, describe, expect, mock, spyOn, test } from "bun:test";
import { PLATFORM } from "renderer/hotkeys";
import {
	type FleetPageClient,
	fleetPageSessions,
	pagesOnTheWay,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetPageSession";
import { zoomablePageFrames } from "renderer/routes/_authenticated/_dashboard/fleet/utils/pageFrameZoom";
import { seenPages } from "renderer/routes/_authenticated/_dashboard/fleet/utils/seenPages";
import {
	FLEET_PAGE_CHANNEL,
	FLEET_PAGE_STORAGE_CHANNEL,
	type FleetPageChange,
	type FleetPageCopy,
	type FleetPageHistory,
} from "shared/types/fleet-pages";
import type { FleetPagePaneData } from "../../../../types";
import type { FleetPageChoicesClient } from "./utils/pageChoices";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { useState } = await import("react");
const { TabVisibilityContext } = await import("@superset/panes");
const { act, cleanup, fireEvent, render, waitFor } = await import(
	"@testing-library/react"
);
const { FleetPagePane } = await import("./FleetPagePane");
const { FleetPagePaneTitle } = await import("../FleetPagePaneTitle");

const PAGE = `fp-${"a".repeat(32)}`;
const titleOf = (version: number) => `Invented title ${version}`;

/** A service that outlives the app, as the real one does. */
function serviceWith(latest: number) {
	const service = {
		latest,
		isFast: false,
		hasFailed: false,
		ageS: 0,
		isQueued: false,
		/** The version the queued publish became. */
		numberedAs: null as number | null,
		/** A publish whose files aren't here. */
		coming: null as string | null,
		copy: undefined as FleetPageCopy | undefined,
		syncs: 0,
		/** The Mac that holds every page doesn't answer. */
		isAway: false,
		committedAt: "2026-12-23T12:00:04Z",
		opened: [] as (number | undefined)[],
		refusal: null as string | null,
		/** Set, a page on its way in isn't there until it says so. */
		drawing: null as PromiseWithResolvers<boolean> | null,
		scripts: false,
		saved: new Map<string, string>(),
		sent: new Map<string, string>(),
		asked: 0,
		sends: [] as FleetPageChange[][],
	};
	const history = (): FleetPageHistory => ({
		page: PAGE,
		title: titleOf(service.latest),
		latest: service.latest,
		updatedAt: null,
		revisions: Array.from({ length: service.latest }, (_, i) => ({
			revision: i + 1,
			publish: service.numberedAs === i + 1 ? "pub-q" : `pub-${i + 1}`,
			title: titleOf(i + 1),
			committedAt: service.committedAt,
		})),
		queued: service.isQueued
			? [{ publish: "pub-q", title: "Invented", queuedAt: service.committedAt }]
			: [],
	});
	const client: FleetPageClient & FleetPageChoicesClient = {
		choices: async () => {
			service.asked += 1;
			const values = [...service.saved].map(([key, json]) => ({
				key,
				json,
				updatedAt: "",
			}));
			const changes = values
				.filter(({ key, json }) => service.sent.get(key) !== json)
				.map(({ key, json }) => ({ key, json }));
			const state = { writable: true, waiting: true, unsent: 0 };
			return { ok: true, value: { ...state, values, changes } };
		},
		saveChoice: async ({ key, json }) => {
			if (json === null) service.saved.delete(key);
			else service.saved.set(key, json);
			return { ok: true, value: null };
		},
		sendChoices: async ({ changes }) => {
			service.sends.push(changes);
			for (const { key, json } of changes) service.sent.set(key, json ?? "");
			return { ok: true, value: { delivered: true } };
		},
		read: async () =>
			service.latest === 0 && !service.isQueued
				? { ok: false, code: "not-found", serving: false, copy: service.copy }
				: service.hasFailed
					? { ok: false, code: "internal", serving: true }
					: {
							ok: true,
							value: {
								history: history(),
								ageS: service.ageS,
								isFast: service.isFast,
							},
							serving: true,
							copy: service.copy,
						},
		open: async ({ revision, publish }) => {
			service.opened.push(revision);
			if (publish && publish === service.coming) {
				return { ok: false, code: "not-found" };
			}
			if (service.refusal) return { ok: false, code: service.refusal };
			if (service.latest === 0 && !service.isQueued)
				return { ok: false, code: "not-found" };
			const shown = revision ?? service.latest;
			return {
				ok: true,
				value: {
					history: history(),
					ageS: service.ageS,
					isFast: service.isFast,
					view: {
						id: `view-${service.opened.length}`,
						title: titleOf(shown),
						url: `about:blank?version=${shown}`,
						revision: service.isQueued ? null : shown,
						publish: service.isQueued
							? "pub-q"
							: (history().revisions[shown - 1]?.publish ?? ""),
						scripts: service.scripts,
					},
				},
			};
		},
		sync: async () => {
			service.syncs += 1;
			if (!service.isAway) service.ageS = 0;
			return { ok: true, value: null };
		},
		release: () => {},
		drop: () => {},
		loaded: async () => (await service.drawing?.promise) ?? true,
		shown: () => {},
	};
	return { service, client };
}

/** Starts the app with `saved`, the pane's data as the last run left it. */
function startApp(
	client: ReturnType<typeof serviceWith>["client"],
	saved: string,
) {
	let latest = saved;
	const App = ({ isVisible = true }: { isVisible?: boolean }) => {
		const [data, setData] = useState<FleetPagePaneData>(JSON.parse(saved));
		latest = JSON.stringify(data);
		return (
			<TabVisibilityContext.Provider value={isVisible}>
				<FleetPagePaneTitle workspaceId="demo" paneId="pane-1" page={PAGE} />
				<FleetPagePane
					workspaceId="demo"
					paneId="pane-1"
					data={data}
					onDataChange={setData}
					onFocus={() => {}}
					client={client}
				/>
			</TabVisibilityContext.Provider>
		);
	};
	const view = render(<App />);
	const frames = () => [...view.container.querySelectorAll("iframe")];
	const versions = () => frames().map(({ src }) => src.split("version=")[1]);
	return {
		view,
		frames,
		versions,
		version: () => versions().at(-1),
		saved: () => latest,
		show: (isVisible: boolean) => view.rerender(<App isVisible={isVisible} />),
	};
}

const NEW_PANE = JSON.stringify({ page: PAGE });

afterEach(() => {
	cleanup();
	pagesOnTheWay.clear();
});

const look = () =>
	act(async () => fleetPageSessions.getState()["pane-1"]?.refresh());

describe("a newer version", () => {
	test("is what a page the user left on an older one opens at", async () => {
		const { service, client } = serviceWith(7);
		const saved = { page: PAGE, revision: 1, follows: true };
		const app = startApp(client, JSON.stringify(saved));
		await waitFor(() => expect(app.version()).toBe("7"));
		expect(service.opened).toEqual([undefined]);
		expect(JSON.parse(app.saved())).toEqual({ ...saved, revision: 7 });
	});

	test("takes the page's place by itself, and one press goes back for good", async () => {
		const { service, client } = serviceWith(2);
		const app = startApp(client, NEW_PANE);
		await waitFor(() => expect(app.version()).toBe("2"));
		expect(app.view.queryByRole("button", { name: /^Back to/ })).toBeNull();
		service.latest = 3;
		await look();
		await waitFor(() => expect(app.version()).toBe("3"));

		fireEvent.click(
			app.view.getByRole("button", { name: "Back to version 2" }),
		);
		await waitFor(() => expect(app.version()).toBe("2"));
		service.latest = 4;
		await look();
		expect(app.version()).toBe("2");
		expect(JSON.parse(app.saved())).toEqual({ page: PAGE, revision: 2 });
		expect(
			app.view.queryByRole("button", { name: /^Back to version/ }),
		).toBeNull();

		fireEvent.click(app.view.getByText("Back to current"));
		await waitFor(() => expect(app.version()).toBe("4"));
	});

	test("that can't open leaves the user's page up, and the next look tries again", async () => {
		const { service, client } = serviceWith(2);
		const app = startApp(client, NEW_PANE);
		await waitFor(() => expect(app.version()).toBe("2"));
		service.latest = 3;
		service.refusal = "corrupt";
		await look();
		expect(app.version()).toBe("2");
		service.refusal = null;
		await look();
		await waitFor(() => expect(app.version()).toBe("3"));
	});

	describe("behind the one the user's reading", () => {
		const startLoading = async () => {
			const { service, client } = serviceWith(2);
			const app = startApp(client, NEW_PANE);
			await waitFor(() => expect(app.version()).toBe("2"));
			const drawing = Promise.withResolvers<boolean>();
			service.drawing = drawing;
			service.latest = 3;
			await look();
			await waitFor(() => expect(app.versions()).toEqual(["2", "3"]));
			const [reading, loading] = app.frames();
			reading?.focus();
			return { app, drawing, reading, loading };
		};

		test("takes its place and the user's keys once it has loaded, in the same frame", async () => {
			const { app, drawing, loading } = await startLoading();
			expect(app.view.getByText(titleOf(2))).toBeTruthy();
			await act(async () => drawing.resolve(true));
			expect(app.frames()).toEqual([loading as HTMLIFrameElement]);
			expect(document.activeElement).toBe(loading as HTMLIFrameElement);
			expect(app.view.getByText(titleOf(3))).toBeTruthy();
		});

		test("goes away when it doesn't load, and the user's keys stay", async () => {
			const { app, drawing, reading } = await startLoading();
			await act(async () => drawing.resolve(false));
			expect(app.frames()).toEqual([reading as HTMLIFrameElement]);
			expect(document.activeElement).toBe(reading as HTMLIFrameElement);
		});
	});

	test("keeps an older version that was picked", async () => {
		const { service, client } = serviceWith(3);
		const app = startApp(client, JSON.stringify({ page: PAGE, revision: 1 }));
		await waitFor(() => expect(app.version()).toBe("1"));
		expect(JSON.parse(app.saved())).toEqual({ page: PAGE, revision: 1 });
		expect(service.opened).toEqual([1]);
	});
});

describe("a publish with no number yet", () => {
	const QUEUED = { page: PAGE, publish: "pub-q", follows: true };
	const start = async () => {
		const { service, client } = serviceWith(1);
		service.isQueued = true;
		const app = startApp(client, JSON.stringify(QUEUED));
		await waitFor(() => expect(app.frames()).toHaveLength(1));
		return { service, app };
	};

	test("opens from this Mac at once while the other Mac is away", async () => {
		const { service, client } = serviceWith(0);
		service.isQueued = true;
		service.ageS = 90_000;
		service.copy = { isCopying: false, code: "unreachable", confirmedAt: null };
		client.sync = () => {
			service.syncs += 1;
			return new Promise(() => {});
		};
		const app = startApp(client, JSON.stringify(QUEUED));
		await waitFor(() => expect(app.frames()).toHaveLength(1));
		await look();
		expect(app.view.queryByText(/newer version is loading/)).toBeNull();
		expect(JSON.parse(app.saved())).toEqual(QUEUED);
		expect(service.syncs).toBe(0);
	});

	test("gives way to the version the user picked, though its number arrives with it", async () => {
		const { service, app } = await start();
		Object.assign(service, { isQueued: false, latest: 3, numberedAs: 3 });
		await act(async () =>
			fleetPageSessions.getState()["pane-1"]?.want({ revision: 1 }),
		);
		await waitFor(() => expect(app.versions()).toEqual(["1"]));
		expect(JSON.parse(app.saved())).toMatchObject({ revision: 1 });
		expect(service.opened).toEqual([undefined, 1]);
	});

	test("stays in its frame when the number arrives, and is saved by it from then", async () => {
		const { service, app } = await start();
		const [frame] = app.frames();
		expect(JSON.parse(app.saved())).toEqual(QUEUED);
		Object.assign(service, { isQueued: false, latest: 2, numberedAs: 2 });
		await look();
		expect(app.frames()).toEqual([frame as HTMLIFrameElement]);
		expect(service.opened).toHaveLength(1);
		expect(JSON.parse(app.saved())).toEqual({
			page: PAGE,
			revision: 2,
			follows: true,
		});
		expect(app.view.getByRole("button", { name: /version 2/i })).toBeTruthy();
	});
});

describe("a page whose files aren't here yet", () => {
	const COMING = { page: PAGE, publish: "pub-q", follows: true };
	const start = async (latest: number) => {
		const { service, client } = serviceWith(latest);
		service.coming = "pub-q";
		const app = startApp(client, JSON.stringify(COMING));
		await look();
		const arrive = () => {
			Object.assign(service, {
				coming: null,
				latest: latest + 1,
				numberedAs: latest + 1,
			});
			return look();
		};
		return { service, client, app, arrive };
	};
	const said = () => document.querySelector("output")?.textContent;
	const UNREACHABLE = /can't reach the Mac that keeps your pages/;

	test("fills in by itself in the same pane, and says why while it waits", async () => {
		const { service, app, arrive } = await start(0);
		expect(app.frames()).toEqual([]);
		expect(said()).toBe("");
		expect(app.view.queryByRole("button", { name: "Try again" })).toBeNull();
		const copy = { isCopying: true, code: null, confirmedAt: null };
		service.copy = copy;
		await look();
		expect(app.view.getByText("Copying this page to this Mac")).toBeTruthy();
		service.copy = { ...copy, isCopying: false, code: "unreachable" };
		await look();
		expect(app.view.getByText(UNREACHABLE)).toBeTruthy();
		service.copy = { ...copy, isCopying: false, code: "storage-full" };
		await look();
		expect(app.view.getByText(/disk is too full/)).toBeTruthy();
		expect(app.view.queryByText(UNREACHABLE)).toBeNull();
		service.copy = { ...copy, isCopying: false, confirmedAt: Date.now() + 1e6 };
		await look();
		expect(app.view.getByText(/hasn't finished sending it/)).toBeTruthy();
		expect(JSON.parse(app.saved())).toEqual(COMING);
		await arrive();
		await waitFor(() => expect(app.version()).toBe("1"));
		expect(said()).toBeUndefined();
		expect(JSON.parse(app.saved())).toEqual({
			page: PAGE,
			revision: 1,
			follows: true,
		});
		expect(service.syncs).toBe(0);
	});

	test("keeps the older version up, with a line that says so, also once the user's back from another workspace", async () => {
		const { service, client, app: left, arrive } = await start(2);
		await waitFor(() => expect(left.version()).toBe("2"));
		expect(said()).toBe("A newer version is loading");
		left.view.unmount();
		const app = startApp(client, left.saved());
		await waitFor(() => expect(app.version()).toBe("2"));
		const [frame] = app.frames();
		expect(said()).toBe("A newer version is loading");
		service.copy = { isCopying: false, code: "unreachable", confirmedAt: null };
		await look();
		expect(said()).toMatch(UNREACHABLE);
		expect(app.frames()).toEqual([frame as HTMLIFrameElement]);
		await arrive();
		await waitFor(() => expect(app.versions()).toEqual(["3"]));
		expect(app.view.queryByText(/newer version is loading/)).toBeNull();
		expect(service.syncs).toBe(0);
	});
});

describe("a page that loads in a tab the user hasn't opened", () => {
	function startHidden(
		client: ReturnType<typeof serviceWith>["client"],
		saved: string,
	) {
		let show = () => {};
		let hide = () => {};
		let latest = saved;
		const App = () => {
			const [isVisible, setIsVisible] = useState(false);
			const [data, setData] = useState<FleetPagePaneData>(JSON.parse(saved));
			show = () => setIsVisible(true);
			hide = () => setIsVisible(false);
			latest = JSON.stringify(data);
			return (
				<TabVisibilityContext.Provider value={isVisible}>
					<FleetPagePane
						workspaceId="demo"
						paneId="pane-1"
						data={data}
						onDataChange={setData}
						onFocus={() => {}}
						client={client}
					/>
				</TabVisibilityContext.Provider>
			);
		};
		const view = render(<App />);
		const version = () =>
			[...view.container.querySelectorAll("iframe")]
				.at(-1)
				?.src.split("version=")[1];
		return {
			view,
			version,
			saved: () => latest,
			show: () => act(show),
			hide: () => act(hide),
		};
	}

	test("shows at the click without opening again, and is saved then", async () => {
		const { service, client } = serviceWith(2);
		const app = startHidden(client, NEW_PANE);
		await waitFor(() => expect(app.version()).toBe("2"));
		expect(app.saved()).toBe(NEW_PANE);
		await app.show();
		await waitFor(() =>
			expect(JSON.parse(app.saved())).toEqual({
				page: PAGE,
				revision: 2,
				follows: true,
			}),
		);
		expect(service.opened).toEqual([undefined]);
	});

	test("a queued one the user saw counts as seen at its number, though the user left the tab before", async () => {
		const element = HTMLElement.prototype as { checkVisibility?: unknown };
		const { checkVisibility } = element;
		element.checkVisibility = () => true;
		seenPages.setState({ seen: {}, queued: {} });
		spyOn(document, "hasFocus").mockReturnValue(true);
		const timers = spyOn(globalThis, "setInterval");
		const cleared = spyOn(globalThis, "clearInterval");
		try {
			const { service, client } = serviceWith(1);
			service.isQueued = true;
			const saved = { page: PAGE, publish: "pub-q", follows: true };
			const app = startHidden(client, JSON.stringify(saved));
			await waitFor(() => expect(app.version()).toBe("1"));
			await app.show();
			await waitFor(() =>
				expect(seenPages.getState().queued[PAGE]?.publish).toBe("pub-q"),
			);
			await app.hide();
			Object.assign(service, { isQueued: false, latest: 2, numberedAs: 2 });
			const stopped: unknown[] = cleared.mock.calls.map(([id]) => id);
			const running = timers.mock.calls.filter(
				([, ms], i) =>
					ms === 15_000 && !stopped.includes(timers.mock.results[i]?.value),
			);
			await act(async () => {
				for (const [tick] of running) (tick as () => void)();
			});
			expect(JSON.parse(app.saved())).toEqual({
				page: PAGE,
				revision: 2,
				follows: true,
			});
			expect(seenPages.getState().seen[PAGE]).toBe(2);
			expect(service.opened).toHaveLength(1);
		} finally {
			mock.restore();
			element.checkVisibility = checkVisibility;
			seenPages.setState({ seen: {}, queued: {} });
		}
	});

	test("shows the version published since it loaded, with nothing to press", async () => {
		const { service, client } = serviceWith(2);
		const app = startHidden(client, NEW_PANE);
		await waitFor(() => expect(app.version()).toBe("2"));
		service.latest = 3;
		await app.show();
		await waitFor(() => expect(app.version()).toBe("3"));
		await waitFor(() => expect(JSON.parse(app.saved()).revision).toBe(3));
	});

	test("comes back at the newest, though the user had read the older one", async () => {
		const { service, client } = serviceWith(2);
		const app = startHidden(client, NEW_PANE);
		await waitFor(() => expect(app.version()).toBe("2"));
		await app.show();
		await waitFor(() => expect(JSON.parse(app.saved()).revision).toBe(2));
		await app.hide();
		service.latest = 3;
		await app.show();
		await waitFor(() => expect(app.version()).toBe("3"));
	});
});

test("the header names the version on screen, not the newest", async () => {
	const { client } = serviceWith(2);
	const saved = JSON.stringify({ page: PAGE, revision: 1 });
	const app = startApp(client, saved);
	await waitFor(() => expect(app.view.getByText(titleOf(1))).toBeTruthy());
	expect(app.view.queryByText(titleOf(2))).toBeNull();
	expect(app.saved()).toBe(saved);

	fireEvent.click(app.view.getByText("Back to current"));
	await waitFor(() => expect(app.view.getByText(titleOf(2))).toBeTruthy());
	expect(app.view.queryByText(titleOf(1))).toBeNull();
});

test("the menu never dates a version in the future", async () => {
	const { service, client } = serviceWith(1);
	service.committedAt = new Date(Date.now() + 40_000).toISOString();
	const app = startApp(client, NEW_PANE);
	await waitFor(() => expect(app.version()).toBe("1"));
	const menu = app.view.getByRole("button", { name: /version 1/i });
	fireEvent.keyDown(menu, { key: "Enter" });
	const row = await app.view.findByRole("menuitem");
	expect(row.textContent).toContain("now");
	expect(row.textContent).not.toContain("in 40 seconds");
});

describe("a copy that may be behind", () => {
	const openMenu = (app: ReturnType<typeof startApp>) =>
		fireEvent.keyDown(app.view.getByRole("button", { name: /version 1/i }), {
			key: "Enter",
		});
	const start = async (ageS: number) => {
		const { service, client } = serviceWith(1);
		service.ageS = ageS;
		const app = startApp(client, NEW_PANE);
		await waitFor(() => expect(app.version()).toBe("1"));
		return { service, app };
	};

	test("adds no bar over the page", async () => {
		const { service, app } = await start(24 * 60);
		expect(app.view.queryByText(/last checked/i)).toBeNull();
		service.hasFailed = true;
		await look();
		expect(app.view.container.querySelector("output")).toBeNull();
		expect(app.view.queryByText(/check/i)).toBeNull();
	});

	test("says so in the version menu, where a check keeps the user's place", async () => {
		const { service, app } = await start(24 * 60);
		openMenu(app);
		const row = await app.view.findByRole("menuitem", { name: /check again/i });
		expect(row.textContent).toContain("24 minutes ago");
		act(() => row.focus());
		await act(async () => void fireEvent.keyDown(row, { key: "Enter" }));
		expect(service.syncs).toBe(1);
		await waitFor(() =>
			expect(row.textContent).toMatch(/last checked.*(now|second)/i),
		);
		expect(document.activeElement === row).toBe(true);
	});

	test("says so when the last look failed, before the user checks", async () => {
		const { service, app } = await start(0);
		service.hasFailed = true;
		await look();
		openMenu(app);
		const row = await app.view.findByRole("menuitem", { name: /check again/i });
		expect(row.textContent).toContain("Couldn't check");
	});

	test("says when that check didn't get through", async () => {
		const { service, app } = await start(24 * 60);
		service.isAway = true;
		openMenu(app);
		const row = await app.view.findByRole("menuitem", { name: /check again/i });
		await act(async () => void fireEvent.click(row));
		await waitFor(() => expect(row.textContent).toContain("Couldn't check"));
	});

	test("is no bar for a publish still queued on this Mac: the title says it", async () => {
		const { service, client } = serviceWith(1);
		service.isQueued = true;
		const app = startApp(client, NEW_PANE);
		await waitFor(() => expect(app.version()).toBe("1"));
		expect(app.view.getByRole("button", { name: /queued/i })).toBeTruthy();
		expect(app.view.getAllByText(/queued/i)).toHaveLength(1);
	});

	test("leaves the menu alone while it's fresh", async () => {
		const { app } = await start(0);
		openMenu(app);
		await app.view.findByRole("menuitem");
		expect(app.view.queryByText("Check again")).toBeNull();
	});
});

test("the saved pane never holds the title or an address", async () => {
	const { client } = serviceWith(2);
	const app = startApp(client, NEW_PANE);
	await waitFor(() => expect(app.version()).toBe("2"));
	expect(JSON.parse(app.saved())).toEqual({
		page: PAGE,
		revision: 2,
		follows: true,
	});
});

describe("how often it looks for a newer version", () => {
	const looks = (isFast: boolean) => {
		const { service, client } = serviceWith(1);
		service.isFast = isFast;
		const timers = spyOn(globalThis, "setInterval");
		const app = startApp(client, NEW_PANE);
		return {
			service,
			app,
			waits: () => timers.mock.calls.map((call) => call[1]),
		};
	};
	afterEach(() => mock.restore());

	test("every 3 s while one process answers", async () => {
		const { waits } = looks(true);
		await waitFor(() => expect(waits()).toContain(3_000));
	});

	test("every 15 s again once a look fails", async () => {
		const { service, waits } = looks(true);
		await waitFor(() => expect(waits().at(-1)).toBe(3_000));
		service.hasFailed = true;
		await act(() => fleetPageSessions.getState()["pane-1"]?.refresh());
		expect(waits().at(-1)).toBe(15_000);
	});

	test("every 15 s while each look starts a process", async () => {
		const { app, waits } = looks(false);
		await waitFor(() => expect(app.version()).toBe("1"));
		expect(waits()).toContain(15_000);
		expect(waits()).not.toContain(3_000);
	});
});

describe("zoom", () => {
	const frameOf = (app: ReturnType<typeof startApp>) => {
		const frame = app.view.container.querySelector("iframe");
		if (!frame) throw new Error("no frame");
		return frame;
	};
	const press = (frame: HTMLIFrameElement, direction: "in" | "out" | "reset") =>
		zoomablePageFrames.get(frame)?.(direction);

	test("steps the page, and is there after a reload and in the next version", async () => {
		const { service, client } = serviceWith(2);
		const first = startApp(client, NEW_PANE);
		await waitFor(() => expect(first.version()).toBe("2"));
		act(() => {
			press(frameOf(first), "in");
			press(frameOf(first), "in");
		});
		expect(frameOf(first).style.zoom).toBe("1.2");
		first.view.unmount();
		service.latest = 3;

		const second = startApp(client, first.saved());
		await waitFor(() => expect(second.version()).toBe("3"));
		expect(frameOf(second).style.zoom).toBe("1.2");
		expect(JSON.parse(second.saved())).toMatchObject({
			revision: 3,
			zoom: 1.2,
		});

		act(() => press(frameOf(second), "reset"));
		expect(frameOf(second).style.zoom).toBe("1");
		expect(JSON.parse(second.saved()).zoom).toBeUndefined();
	});

	test("a pinch scales this page's frame, and no other window can", async () => {
		const { client } = serviceWith(1);
		const app = startApp(client, NEW_PANE);
		await waitFor(() => expect(app.version()).toBe("1"));
		const frame = frameOf(app);
		for (const side of ["offsetWidth", "offsetHeight"]) {
			Object.defineProperty(frame, side, { value: 400 });
		}
		const viewport = { scale: 2, x: 100, y: 50, width: 400, height: 400 };
		const data = { channel: FLEET_PAGE_CHANNEL, type: "pinch", viewport };
		const send = (source: Window | null) =>
			window.dispatchEvent(
				Object.assign(new Event("message"), { data, source }),
			);
		send(window);
		expect(frame.style.transform).toBe("");
		send(frame.contentWindow);
		expect(frame.style.transform).toBe("translate(-100px, -50px) scale(2)");
	});
});

describe("what a page saves", () => {
	const SEND = "Send to session";
	const start = async (saved: Record<string, string> = {}, scripts = true) => {
		const { service, client } = serviceWith(2);
		service.scripts = scripts;
		service.saved = new Map(Object.entries(saved));
		const app = startApp(client, NEW_PANE);
		await waitFor(() => expect(app.version()).toBe("2"));
		return { service, client, app };
	};
	/** What the page's own scripts could send. Returns what the app answers. */
	const pageIn = (frame: HTMLIFrameElement | undefined) => {
		const source = frame?.contentWindow;
		if (!source) throw new Error("no frame");
		const answers: Record<string, unknown>[] = [];
		source.postMessage = ((answer: Record<string, unknown>) => {
			if (answer.channel === FLEET_PAGE_STORAGE_CHANNEL) answers.push(answer);
		}) as typeof source.postMessage;
		const say = (message: object) =>
			act(async () => {
				const data = { channel: FLEET_PAGE_STORAGE_CHANNEL, v: 1, ...message };
				window.dispatchEvent(
					Object.assign(new Event("message"), { data, source }),
				);
			});
		return { answers, say };
	};
	const press = async (app: ReturnType<typeof startApp>) => {
		const button = () =>
			app.view.getByRole("button", { name: SEND }) as HTMLButtonElement;
		await waitFor(() => expect(button().disabled).toBe(false));
		await act(async () => void fireEvent.click(button()));
	};

	test("shows below it, and one press sends exactly that", async () => {
		const { service, app } = await start();
		const { say, answers } = pageIn(app.frames()[0]);
		await say({ id: 1, op: "ready" });
		expect(app.view.queryByRole("button", { name: SEND })).toBeNull();
		await say({ id: 2, op: "set", key: "ship", value: true });
		await waitFor(() => expect(answers).toHaveLength(2));
		expect(app.view.getByText("ship")).toBeTruthy();
		await press(app);
		expect(service.sends).toEqual([[{ key: "ship", json: "true" }]]);
		expect(app.view.getByText("Sent to the session")).toBeTruthy();
	});

	/** A page with something saved, and the user's keys in it. `asked` is what it was told. */
	const startKeys = async () => {
		const started = await start({ ship: "true" });
		await waitFor(() =>
			expect(started.app.view.getByText("ship")).toBeTruthy(),
		);
		const [frame] = started.app.frames();
		const { say } = pageIn(frame);
		const asked: unknown[] = [];
		if (!frame?.contentWindow) throw new Error("no frame");
		frame.contentWindow.postMessage = ((request: { type: string }) => {
			if (request.type === "send") asked.push(request);
		}) as typeof frame.contentWindow.postMessage;
		const isMac = PLATFORM === "mac";
		const key = { key: "Enter", code: "Enter" };
		const mods = { metaKey: isMac, ctrlKey: !isMac };
		const pressKey = (more = {}) =>
			act(async () => {
				fireEvent.keyDown(document, { ...key, ...mods, ...more });
				fireEvent.keyUp(document, { ...key, ...mods });
			});
		const wait = (ms: number) =>
			act(() => new Promise<void>((done) => setTimeout(done, ms)));
		const hear = () => say({ channel: FLEET_PAGE_CHANNEL, type: "heard" });
		return { ...started, frame, asked, pressKey, wait, hear };
	};

	test("⌘Return in the page sends it, but not as the page takes the keyboard", async () => {
		const { service, frame, asked, pressKey, wait, hear } = await startKeys();
		await pressKey();
		frame.focus();
		await pressKey();
		expect(asked).toEqual([]);
		// Straight from another page's frame, which sends this window no blur.
		const other = document.createElement("iframe");
		document.body.append(other);
		other.focus();
		await wait(520);
		frame.focus();
		await pressKey();
		expect(asked).toEqual([]);
		other.remove();
		await wait(520);
		await pressKey({ repeat: true });
		expect(asked).toEqual([]);
		await pressKey();
		expect(asked).toEqual([{ channel: FLEET_PAGE_CHANNEL, type: "send" }]);
		await wait(600);
		expect(service.sends).toEqual([]);
		await hear();
		expect(service.sends).toEqual([]);
		await waitFor(() => expect(service.sends).toHaveLength(1), {
			timeout: 2_000,
		});
		expect(service.sends).toEqual([[{ key: "ship", json: "true" }]]);
	});

	test("leaving the tab ends a press", async () => {
		const { service, app, frame, pressKey, wait, hear } = await startKeys();
		frame.focus();
		await wait(620);
		await pressKey();
		await hear();
		app.show(false);
		await wait(620);
		expect(service.sends).toEqual([]);
	});

	test("no message sends it", async () => {
		const { service, app } = await start({ ship: "true" });
		const { say, answers } = pageIn(app.frames()[0]);
		for (const forged of [
			{ id: 1, op: "send" },
			{ id: 2, op: "state-send", values: { ship: true } },
			{ id: 3, op: "ready", type: "send", channel: FLEET_PAGE_CHANNEL },
			{ type: "click", target: SEND },
		]) {
			await say(forged);
		}
		expect(service.sends).toEqual([]);
		expect(answers).toEqual([]);
	});

	test("is still there after a reload, until the user sends it", async () => {
		const { service, client, app } = await start({ ship: "true" });
		await waitFor(() => expect(app.view.getByText("ship")).toBeTruthy());
		app.view.unmount();
		const again = startApp(client, NEW_PANE);
		await waitFor(() => expect(again.view.getByText("ship")).toBeTruthy());
		await press(again);
		again.view.unmount();
		const last = startApp(client, NEW_PANE);
		const before = service.asked;
		await waitFor(() => expect(service.asked).toBeGreaterThan(before));
		expect(last.view.queryByText("ship")).toBeNull();
	});

	test("reaches a new version once it's on screen, and only then", async () => {
		const { service, app } = await start({ ship: "true" });
		const drawing = Promise.withResolvers<boolean>();
		service.drawing = drawing;
		service.latest = 3;
		await look();
		await waitFor(() => expect(app.versions()).toEqual(["2", "3"]));
		const { say, answers } = pageIn(app.frames()[1]);
		await say({ id: 1, op: "ready" });
		await say({ id: 2, op: "set", key: "ship", value: false });
		expect(answers).toEqual([]);
		expect(service.saved.get("ship")).toBe("true");
		await act(async () => drawing.resolve(true));
		await waitFor(() => expect(answers).toHaveLength(1));
		expect(answers[0]).toMatchObject({
			id: 1,
			ok: true,
			values: [{ key: "ship", value: true }],
		});
		expect(service.saved.get("ship")).toBe("true");
	});

	test("is nothing when its service can't save, and there's no bar", async () => {
		const { service, app } = await start({ ship: "true" }, false);
		const { say, answers } = pageIn(app.frames()[0]);
		await say({ id: 1, op: "ready" });
		await say({ id: 2, op: "set", key: "ship", value: false });
		expect(answers).toEqual([]);
		expect(service.asked).toBe(0);
		expect(app.view.queryByText("ship")).toBeNull();
	});
});

test("a forged size doesn't move the page's frame", async () => {
	const { client } = serviceWith(1);
	const app = startApp(client, NEW_PANE);
	await waitFor(() => expect(app.version()).toBe("1"));
	const [frame] = app.frames();
	const before = frame?.parentElement?.className;
	for (const px of [-40, 1e9, Number.NaN, "34"]) {
		const data = { channel: FLEET_PAGE_CHANNEL, type: "top-inset", px };
		const source = frame?.contentWindow;
		act(() => {
			window.dispatchEvent(
				Object.assign(new Event("message"), { data, source }),
			);
		});
	}
	expect(frame?.parentElement?.className).toBe(before as string);
});

test("at Max translucency a page that cleared its ground shows the glass, and only then", async () => {
	const root = document.documentElement;
	const { client } = serviceWith(1);
	const app = startApp(client, NEW_PANE);
	await waitFor(() => expect(app.version()).toBe("1"));
	const [frame] = app.frames();
	const source = frame?.contentWindow;
	if (!frame || !source) throw new Error("no frame");
	const asked: unknown[] = [];
	source.postMessage = ((request: { type: string; theme?: unknown }) => {
		if (request.type === "glass") asked.push(request.theme);
	}) as typeof source.postMessage;
	const say = (message: object) =>
		act(async () => {
			const data = { channel: FLEET_PAGE_CHANNEL, ...message };
			window.dispatchEvent(
				Object.assign(new Event("message"), { data, source }),
			);
		});
	const isSolid = () => frame.classList.contains("bg-background");
	const isHeldBack = () =>
		frame.parentElement?.classList.contains("opacity-[0.01]");

	await say({ type: "ready" });
	await act(async () => {
		root.dataset.fleetGlass = "max";
	});
	await waitFor(() => expect(asked).toEqual([null, "dark"]));
	expect(isSolid()).toBe(true);
	expect(isHeldBack()).toBe(true);
	await say({ type: "glass", isClear: true });
	expect(isSolid()).toBe(false);
	expect(isHeldBack()).toBe(false);
	expect(frame.style.colorScheme).toBe("dark");

	await act(async () => {
		root.dataset.fleetGlass = "high";
	});
	await waitFor(() => expect(asked.at(-1)).toBeNull());
	await say({ type: "glass", isClear: false });
	expect(isSolid()).toBe(true);
	delete root.dataset.fleetGlass;
});
