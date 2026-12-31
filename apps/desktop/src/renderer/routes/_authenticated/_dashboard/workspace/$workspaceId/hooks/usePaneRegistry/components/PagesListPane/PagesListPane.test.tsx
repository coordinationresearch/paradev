import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { RendererContext } from "@superset/panes";
import type { AppRouter } from "@superset/trpc";
import type { TRPCLink } from "@trpc/client";
import type { PagesListPaneData, PaneViewerData } from "../../../../types";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { createCollection, localOnlyCollectionOptions } = await import(
	"@tanstack/react-db"
);
const { QueryClient } = await import("@tanstack/react-query");
const { observable } = await import("@trpc/server/observable");
const { createWorkspaceStore } = await import("@superset/panes");
const { cleanup, fireEvent, render, waitFor } = await import(
	"@testing-library/react"
);
const { cloudTrpc } = await import("renderer/lib/cloud-trpc");
const { CollectionsContext } = await import(
	"renderer/routes/_authenticated/providers/CollectionsProvider/CollectionsProvider"
);
type CollectionsContextType =
	import("renderer/routes/_authenticated/providers/CollectionsProvider/CollectionsProvider").CollectionsContextType;
const { PagesListPane } = await import("./PagesListPane");

const SECRET = "Invented merger";
const WORKSPACES: Record<string, string> = {
	"ws-a": SECRET,
	"ws-b": "Garden notes",
};

let cloudCalls: unknown[];
let isOn: boolean;

const link: TRPCLink<AppRouter> = () => (call) =>
	observable((observer) => {
		cloudCalls.push(call.op.input);
		observer.next({ result: { data: { items: [], nextCursor: null } } });
		observer.complete();
	});

const privateClient = {
	list: async (workspaceId: string) =>
		isOn
			? {
					ok: true as const,
					value: [
						{
							page: `fp-${workspaceId}`,
							title: WORKSPACES[workspaceId] ?? "",
							latest: 1,
							updatedAt: null,
						},
					],
				}
			: { ok: false as const, code: "disabled" },
};

function renderPane() {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false } },
	});
	const client = cloudTrpc.createClient({ links: [link] });
	const store = createWorkspaceStore<PaneViewerData>();
	store
		.getState()
		.addTab({ panes: [{ kind: "pages-list", data: {} as PagesListPaneData }] });
	const tab = store.getState().tabs[0];
	const pane = tab && Object.values(tab.panes)[0];
	const context = {
		pane,
		tab,
		store,
		isActive: true,
		actions: { updateData: () => {}, focus: () => {} },
	} as unknown as RendererContext<PaneViewerData>;
	const collections = {
		userPreferences: createCollection(
			localOnlyCollectionOptions({ getKey: (row: { id: string }) => row.id }),
		),
	} as unknown as CollectionsContextType;
	const paneFor = (workspaceId: string) => (
		<cloudTrpc.Provider client={client} queryClient={queryClient}>
			<CollectionsContext.Provider value={collections}>
				<PagesListPane
					context={context}
					workspaceId={workspaceId}
					onCreateNewAgentSession={(async () => {}) as never}
					onFocusAgentTerminal={() => {}}
					privateClient={privateClient}
				/>
			</CollectionsContext.Provider>
		</cloudTrpc.Provider>
	);
	const view = render(paneFor("ws-a"));
	return {
		view,
		queryClient,
		switchTo: (workspaceId: string) => view.rerender(paneFor(workspaceId)),
	};
}

const LOCAL = "Filter private pages on this Mac";
/** Longer than the cloud search's debounce. */
const settle = () => Bun.sleep(260);

beforeEach(() => {
	cloudCalls = [];
	isOn = true;
});
afterEach(cleanup);

describe("PagesListPane", () => {
	test("a private filter stays here: no cloud call, query key or other workspace gets it", async () => {
		const { view, queryClient, switchTo } = renderPane();
		const filter = await view.findByPlaceholderText(LOCAL);
		await waitFor(() => expect(cloudCalls.length).toBeGreaterThan(0));
		const before = cloudCalls.length;
		fireEvent.change(filter, { target: { value: "merger" } });
		expect(view.getByText(SECRET)).toBeTruthy();
		fireEvent.change(filter, { target: { value: "nothing like it" } });
		expect(view.queryByText(SECRET)).toBeNull();
		await settle();
		expect(cloudCalls).toHaveLength(before);

		switchTo("ws-b");
		expect(await view.findByText("Garden notes")).toBeTruthy();
		expect(view.queryByText(SECRET)).toBeNull();
		expect((view.getByPlaceholderText(LOCAL) as HTMLInputElement).value).toBe(
			"",
		);
		await settle();
		const seen = JSON.stringify([
			cloudCalls,
			queryClient
				.getQueryCache()
				.getAll()
				.map((query) => query.queryKey),
		]);
		expect(seen).not.toContain("nothing like it");
		expect(seen).not.toContain("merger");
	});

	test("the Paradev search leaves the private list alone", async () => {
		const { view } = renderPane();
		const search = await view.findByPlaceholderText("Search Paradev pages");
		fireEvent.change(search, { target: { value: "roadmap" } });
		await waitFor(() =>
			expect(JSON.stringify(cloudCalls)).toContain("roadmap"),
		);
		expect(view.getByText(SECRET)).toBeTruthy();
	});

	test("off, the pane is the one it always was", async () => {
		isOn = false;
		const { view } = renderPane();
		await waitFor(() => expect(cloudCalls.length).toBeGreaterThan(0));
		expect(view.getByPlaceholderText("Search pages")).toBeTruthy();
		expect(view.queryByPlaceholderText(LOCAL)).toBeNull();
		expect(view.queryByText("Private pages")).toBeNull();
	});
});
