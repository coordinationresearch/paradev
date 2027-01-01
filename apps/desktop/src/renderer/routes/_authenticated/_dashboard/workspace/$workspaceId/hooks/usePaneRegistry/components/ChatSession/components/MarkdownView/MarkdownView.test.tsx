import { afterEach, expect, mock, test } from "bun:test";
import type { ContextType } from "react";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { QueryClient, QueryClientProvider } = await import(
	"@tanstack/react-query"
);
const { workspaceTrpc } = await import("@superset/workspace-client");
const {
	createMemoryHistory,
	createRootRoute,
	createRouter,
	RouterContextProvider,
} = await import("@tanstack/react-router");
const { act, cleanup, fireEvent, render } = await import(
	"@testing-library/react"
);
const { getQueryKey } = await import("@trpc/react-query");
const { env } = await import("renderer/env.renderer");
const { cloudTrpc } = await import("renderer/lib/cloud-trpc");
const { HostWorkspacesContext } = await import(
	"renderer/routes/_authenticated/providers/HostWorkspacesProvider"
);
const { ChatPaneActionsProvider } = await import(
	"../../providers/ChatPaneActionsProvider"
);
const { collectHighlights } = await import(
	"../Transcript/utils/transcriptHighlights"
);
const { MarkdownView } = await import("./MarkdownView");

afterEach(cleanup);

const NO_HOST_WORKSPACES = {
	findWorkspace: () => undefined,
} as unknown as NonNullable<ContextType<typeof HostWorkspacesContext>>;

test("find skips page cards while matching settled and streaming Markdown blocks", () => {
	const slug = "report-a3f9k";
	const url = `${env.NEXT_PUBLIC_WEB_URL}/page/${slug}`;
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false, staleTime: Infinity } },
	});
	queryClient.setQueryData(
		getQueryKey(cloudTrpc.page.preview, { slug }, "query"),
		{
			status: "readable",
			preview: {
				id: "page-1",
				slug,
				url,
				title: "report preview",
				description: "report details",
				updatedAt: new Date(),
				thumbnailUrl: null,
				createdBy: null,
			},
		},
	);
	const client = cloudTrpc.createClient({ links: [] });
	const router = createRouter({
		routeTree: createRootRoute(),
		history: createMemoryHistory(),
	});
	const message = (text: string) => (
		<cloudTrpc.Provider client={client} queryClient={queryClient}>
			<RouterContextProvider router={router}>
				<ChatPaneActionsProvider openPage={() => {}}>
					<MarkdownView findItemId="message-1" pageCards text={text} />
				</ChatPaneActionsProvider>
			</RouterContextProvider>
		</cloudTrpc.Provider>
	);
	const text = `[report](${url})\n\nA second report.`;
	const view = render(message(text));
	expect(view.getByRole("button").textContent).toContain("report preview");
	const current = { rowKey: "row-1", itemId: "message-1", occurrence: 1 };
	const plan = collectHighlights(view.container, "report", current);
	expect(plan.ranges).toHaveLength(2);
	expect(plan.current?.startContainer.textContent).toBe("A second report.");
	expect(collectHighlights(view.container, "preview", null).ranges).toEqual([]);

	view.rerender(message(`${text}\n\n\`\`\`text\nstreamed report`));
	const streaming = collectHighlights(view.container, "report", {
		...current,
		occurrence: 2,
	});
	expect(streaming.ranges).toHaveLength(3);
	expect(streaming.current?.toString()).toBe("report");
	expect(streaming.current?.startContainer.textContent).toContain(
		"streamed report",
	);
});

test("a workspace deep link opens the workspace in the app, with or without a modifier key", async () => {
	const router = createRouter({
		routeTree: createRootRoute(),
		history: createMemoryHistory(),
	});
	const openLink = mock(() => true);
	const view = render(
		<RouterContextProvider router={router}>
			<HostWorkspacesContext.Provider value={NO_HOST_WORKSPACES}>
				<ChatPaneActionsProvider openLink={openLink}>
					<MarkdownView text="[open it](superset://v2-workspace/workspace-2)" />
				</ChatPaneActionsProvider>
			</HostWorkspacesContext.Provider>
		</RouterContextProvider>,
	);

	await act(async () => {
		fireEvent.click(view.getByRole("link"), { metaKey: true });
	});

	expect(router.history.location.pathname).toBe("/workspace/workspace-2");
	expect(openLink).not.toHaveBeenCalled();
});

test("workspace images need a workspace, while HTTPS images retain Streamdown's viewer", () => {
	const router = createRouter({
		routeTree: createRootRoute(),
		history: createMemoryHistory(),
	});
	const view = render(
		<RouterContextProvider router={router}>
			<MarkdownView
				text={
					"![Local](plans/local/shot.png) ![Web](https://example.com/shot.png) ![Escape](../private.png) ![](bad.svg)"
				}
			/>
		</RouterContextProvider>,
	);
	expect(view.container.textContent).toContain("Local");
	expect(view.container.textContent).toContain("Escape");
	expect(view.container.textContent).toContain("Image blocked");
	const images = view.container.querySelectorAll("img");
	expect(images).toHaveLength(1);
	expect(images[0]?.getAttribute("src")).toBe("https://example.com/shot.png");
	expect(images[0]?.getAttribute("alt")).toBe("Web");
});

test("a finished reply keeps a bracket or an asterisk that never closes", () => {
	const text = 'Starts with "[Request interrupted" here.\n\nThen **two stars.';
	const router = createRouter({
		routeTree: createRootRoute(),
		history: createMemoryHistory(),
	});
	const view = render(
		<RouterContextProvider router={router}>
			<MarkdownView final text={text} />
		</RouterContextProvider>,
	);
	expect(view.container.textContent).toContain('"[Request interrupted"');
	expect(view.container.textContent).toContain("**two stars");
});

test("a link alone on its line gives way to its card, and one in a sentence stays", async () => {
	const post = "https://x.com/ada/status/123";
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false, staleTime: Infinity } },
	});
	queryClient.setQueryData(
		getQueryKey(
			workspaceTrpc.linkPreview.get,
			{ url: post, image: true },
			"query",
		),
		{
			title: "Ada (@ada)",
			description: "early light",
			iconDataUrl: null,
			image: null,
			post: {
				network: "x",
				handle: "ada",
				name: "Ada",
				text: "early light",
				article: null,
				quote: null,
				photos: 0,
				videos: 0,
				stats: { likes: 1200 },
				atMs: null,
				faceDataUrl: null,
			},
		},
	);
	const router = createRouter({
		routeTree: createRootRoute(),
		history: createMemoryHistory(),
	});
	const openLink = mock(() => true);
	const message = (props: { final?: boolean; workspaceId?: string }) => (
		<workspaceTrpc.Provider
			client={workspaceTrpc.createClient({ links: [] })}
			queryClient={queryClient}
		>
			<QueryClientProvider client={queryClient}>
				<RouterContextProvider router={router}>
					<ChatPaneActionsProvider
						openLink={openLink}
						workspaceId={props.workspaceId}
					>
						<MarkdownView
							final={props.final}
							text={`Read ${post} first.\n\nThe post:\n${post}`}
							webCards
						/>
					</ChatPaneActionsProvider>
				</RouterContextProvider>
			</QueryClientProvider>
		</workspaceTrpc.Provider>
	);
	const cards = () => view.container.querySelectorAll("[data-web-link-card]");
	const view = render(message({ workspaceId: "ws-1" }));
	expect(cards()).toHaveLength(0);

	view.rerender(message({ final: true, workspaceId: "ws-1" }));
	expect(cards()).toHaveLength(1);
	expect(cards()[0]?.textContent).toContain("early light");
	expect(cards()[0]?.textContent).toContain("1.2K");
	expect(view.container.textContent).toContain("The post:");
	expect(view.container.textContent?.split(post)).toHaveLength(2);
	fireEvent.click(cards()[0] as Element);
	expect(openLink).toHaveBeenCalledTimes(1);

	view.rerender(message({ final: true }));
	expect(cards()).toHaveLength(0);
});
