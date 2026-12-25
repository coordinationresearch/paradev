import { afterEach, describe, expect, test } from "bun:test";
import type { FleetPageClient } from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetPageSession";
import type { FleetPageHistory } from "shared/types/fleet-pages";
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
	const service = { latest, opened: [] as (number | undefined)[] };
	const history = (): FleetPageHistory => ({
		page: PAGE,
		title: titleOf(service.latest),
		latest: service.latest,
		updatedAt: null,
		revisions: Array.from({ length: service.latest }, (_, i) => ({
			revision: i + 1,
			title: titleOf(i + 1),
			committedAt: "2026-12-23T12:00:04Z",
		})),
		queued: [],
	});
	const client: FleetPageClient = {
		read: async () => ({
			ok: true,
			value: { history: history(), ageS: 0, serving: true },
		}),
		open: async ({ revision }) => {
			service.opened.push(revision);
			const shown = revision ?? service.latest;
			return {
				ok: true,
				value: {
					history: history(),
					ageS: 0,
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
		release: () => {},
		loaded: () => {},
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

describe("a reload", () => {
	test("reopens the version being read and offers the one published since", async () => {
		const { service, client } = serviceWith(2);
		const first = startApp(client, NEW_PANE);
		await waitFor(() => expect(first.version()).toBe("2"));
		expect(first.view.queryByText(offer)).toBeNull();
		first.view.unmount();
		service.latest = 3;

		const second = startApp(client, first.saved());
		await waitFor(() => expect(second.version()).toBe("2"));
		expect(second.view.getByText(offer)).toBeTruthy();
		expect(service.opened).toEqual([undefined, 2]);

		const button = second.view.getAllByRole("button")[1];
		if (!button) throw new Error("no banner button");
		fireEvent.click(button);
		await waitFor(() => expect(second.version()).toBe("3"));
		expect(JSON.parse(second.saved())).toEqual({
			page: PAGE,
			revision: 3,
			follows: true,
		});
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
		let latest = saved;
		const App = () => {
			const [isVisible, setIsVisible] = useState(false);
			const [data, setData] = useState<FleetPagePaneData>(JSON.parse(saved));
			show = () => setIsVisible(true);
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
		return { view, version, saved: () => latest, show: () => act(show) };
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

	test("keeps the version its tab names, and offers the newer one", async () => {
		const { service, client } = serviceWith(3);
		const saved = JSON.stringify({ page: PAGE, revision: 2, follows: true });
		const app = startHidden(client, saved);
		await waitFor(() => expect(app.version()).toBe("2"));
		await app.show();
		await waitFor(() => expect(app.view.getByText(offer)).toBeTruthy());
		expect(app.version()).toBe("2");
		expect(service.opened).toEqual([2]);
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
