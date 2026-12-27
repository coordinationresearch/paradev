import { afterEach, describe, expect, mock, spyOn, test } from "bun:test";
import {
	type FleetPageClient,
	fleetPageSessions,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetPageSession";
import { zoomablePageFrames } from "renderer/routes/_authenticated/_dashboard/fleet/utils/pageFrameZoom";
import {
	FLEET_PAGE_CHANNEL,
	type FleetPageHistory,
} from "shared/types/fleet-pages";
import type { FleetPagePaneData } from "../../../../types";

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
		committedAt: "2026-12-23T12:00:04Z",
		opened: [] as (number | undefined)[],
		/** Set, it holds each open until it settles: true once the user stopped it. */
		hold: null as PromiseWithResolvers<boolean> | null,
	};
	const history = (): FleetPageHistory => ({
		page: PAGE,
		title: titleOf(service.latest),
		latest: service.latest,
		updatedAt: null,
		revisions: Array.from({ length: service.latest }, (_, i) => ({
			revision: i + 1,
			publish: `pub-${i + 1}`,
			title: titleOf(i + 1),
			committedAt: service.committedAt,
		})),
		queued: [],
	});
	const client: FleetPageClient = {
		read: async () =>
			service.hasFailed
				? { ok: false, code: "internal", serving: true }
				: {
						ok: true,
						value: { history: history(), ageS: 0, isFast: service.isFast },
						serving: true,
					},
		open: async ({ revision }) => {
			service.opened.push(revision);
			if (await service.hold?.promise) return { ok: false, code: "superseded" };
			const shown = revision ?? service.latest;
			return {
				ok: true,
				value: {
					history: history(),
					ageS: 0,
					isFast: service.isFast,
					view: {
						id: `view-${service.opened.length}`,
						title: titleOf(shown),
						url: `about:blank?version=${shown}`,
						revision: shown,
						publish: `pub-${shown}`,
					},
				},
			};
		},
		sync: async () => ({ ok: true, value: null }),
		stay: () => service.hold?.resolve(true),
		release: () => {},
		loaded: () => {},
		shown: () => {},
	};
	return { service, client };
}

/** Starts the app with `saved`, the pane's data as the last run left it. */
function startApp(client: FleetPageClient, saved: string) {
	let latest = saved;
	const App = () => {
		const [data, setData] = useState<FleetPagePaneData>(JSON.parse(saved));
		latest = JSON.stringify(data);
		return (
			<>
				<FleetPagePaneTitle workspaceId="demo" paneId="pane-1" page={PAGE} />
				<FleetPagePane
					workspaceId="demo"
					paneId="pane-1"
					data={data}
					onDataChange={setData}
					onFocus={() => {}}
					client={client}
				/>
			</>
		);
	};
	const view = render(<App />);
	const version = () =>
		view.container.querySelector("iframe")?.src.split("version=")[1];
	return { view, version, saved: () => latest };
}

const NEW_PANE = JSON.stringify({ page: PAGE });
const offer = /version 3/i;

afterEach(cleanup);

/** What the app's code in the page's frame says at the user's first scroll or click. */
const touch = (container: HTMLElement) => {
	const source = container.querySelector("iframe")?.contentWindow;
	const data = { channel: FLEET_PAGE_CHANNEL, type: "touch" };
	act(() => {
		window.dispatchEvent(Object.assign(new Event("message"), { data, source }));
	});
};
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

	test("takes the page's place while the user hasn't touched it", async () => {
		const { service, client } = serviceWith(2);
		const app = startApp(client, NEW_PANE);
		await waitFor(() => expect(app.version()).toBe("2"));
		service.latest = 3;
		await look();
		await waitFor(() => expect(app.version()).toBe("3"));
		expect(app.view.queryByRole("button", { name: "View" })).toBeNull();
		expect(service.opened).toEqual([undefined, 3]);
	});

	test("is offered once the user has, and the next one comes by itself again", async () => {
		const { service, client } = serviceWith(2);
		const app = startApp(client, NEW_PANE);
		await waitFor(() => expect(app.version()).toBe("2"));
		touch(app.view.container);
		service.latest = 3;
		await look();
		expect(app.view.getByText(offer)).toBeTruthy();
		expect(app.version()).toBe("2");

		fireEvent.click(app.view.getByRole("button", { name: "View" }));
		await waitFor(() => expect(app.version()).toBe("3"));
		service.latest = 4;
		await look();
		await waitFor(() => expect(app.version()).toBe("4"));
	});

	test("on its way stops when the user starts to read, and is offered", async () => {
		const { service, client } = serviceWith(2);
		const app = startApp(client, NEW_PANE);
		await waitFor(() => expect(app.version()).toBe("2"));
		service.latest = 3;
		service.hold = Promise.withResolvers();
		await look();
		expect(service.opened).toEqual([undefined, 3]);
		touch(app.view.container);
		await look();
		expect(app.version()).toBe("2");
		expect(app.view.getByText(offer)).toBeTruthy();

		service.hold = null;
		fireEvent.click(app.view.getByRole("button", { name: "View" }));
		await waitFor(() => expect(app.version()).toBe("3"));
	});

	test("the user asked for still comes when the user scrolls the old one", async () => {
		const { service, client } = serviceWith(2);
		const app = startApp(client, NEW_PANE);
		await waitFor(() => expect(app.version()).toBe("2"));
		touch(app.view.container);
		service.latest = 3;
		await look();
		const hold = Promise.withResolvers<boolean>();
		service.hold = hold;
		fireEvent.click(app.view.getByRole("button", { name: "View" }));
		touch(app.view.container);
		hold.resolve(false);
		await waitFor(() => expect(app.version()).toBe("3"));
	});

	test("keeps an older version that was picked, and offers nothing over it", async () => {
		const { service, client } = serviceWith(3);
		const app = startApp(client, JSON.stringify({ page: PAGE, revision: 1 }));
		await waitFor(() => expect(app.version()).toBe("1"));
		expect(JSON.parse(app.saved())).toEqual({ page: PAGE, revision: 1 });
		expect(service.opened).toEqual([1]);
	});
});

describe("a page that loads in a tab the user hasn't opened", () => {
	function startHidden(client: FleetPageClient, saved: string) {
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
			view.container.querySelector("iframe")?.src.split("version=")[1];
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

	test("shows the version published since it loaded, with nothing to press", async () => {
		const { service, client } = serviceWith(2);
		const app = startHidden(client, NEW_PANE);
		await waitFor(() => expect(app.version()).toBe("2"));
		service.latest = 3;
		await app.show();
		await waitFor(() => expect(app.version()).toBe("3"));
		await waitFor(() => expect(JSON.parse(app.saved()).revision).toBe(3));
		expect(app.view.queryByText(offer)).toBeNull();
	});

	test("is still the user's to read once the user's back, with nothing new", async () => {
		const { service, client } = serviceWith(2);
		const app = startHidden(client, NEW_PANE);
		await app.show();
		await waitFor(() => expect(app.version()).toBe("2"));
		touch(app.view.container);
		await app.hide();
		await app.show();
		touch(app.view.container);
		service.latest = 3;
		await look();
		expect(app.version()).toBe("2");
		expect(app.view.getByText(offer)).toBeTruthy();
	});

	test("comes back at the newest, though the user had read the older one", async () => {
		const { service, client } = serviceWith(2);
		const app = startHidden(client, NEW_PANE);
		await waitFor(() => expect(app.version()).toBe("2"));
		await app.show();
		await waitFor(() => expect(JSON.parse(app.saved()).revision).toBe(2));
		touch(app.view.container);
		await app.hide();
		service.latest = 3;
		await app.show();
		await waitFor(() => expect(app.version()).toBe("3"));
		expect(app.view.queryByText(offer)).toBeNull();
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
