import { afterEach, expect, mock, test } from "bun:test";
import type { AppRouter } from "@superset/trpc";
import type { PageToolHost } from "@superset/ui/page-comments";
import type { TRPCLink } from "@trpc/client";
import type { ReactNode } from "react";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

interface FrameProps {
	src: string;
	presenceUrl?: unknown;
	onPublished?: () => void;
	toolHost?: PageToolHost;
}

let frame: FrameProps | null = null;
let version = 1;
let called: string[] = [];

const realComments = await import("@superset/ui/page-comments");
mock.module("@superset/ui/page-comments", () => ({
	...realComments,
	PageCommentsView: (props: FrameProps) => {
		frame = props;
		return <div data-testid="frame">{props.src}</div>;
	},
	CommentProvider: ({ children }: { children: ReactNode }) => children,
	CommentsPanel: () => null,
	AllCommentsButton: () => null,
}));
const realCloud = await import("@superset/cloud-client");
mock.module("@superset/cloud-client", () => ({
	...realCloud,
	usePageComments: () => ({}),
}));
mock.module(
	"renderer/routes/_authenticated/_dashboard/hooks/usePluginMutations",
	() => ({ usePluginMutations: () => ({ install: async () => true }) }),
);
mock.module("./components/MarkCommentsRead", () => ({
	MarkCommentsRead: () => null,
}));
mock.module("./components/CommentDeepLink", () => ({
	CommentDeepLink: () => null,
}));
const ME = "user-1";
const replaced: number[] = [];
const realAuth = await import("renderer/lib/auth-client");
mock.module("renderer/lib/auth-client", () => ({
	...realAuth,
	authClient: {
		useSession: () => ({ data: { user: { id: ME, name: "Sample" } } }),
	},
}));

const PAGE = "00000000-0000-4000-8000-000000000001";
const answer = (path: string): unknown => {
	called.push(path);
	if (path === "page.pull")
		return {
			id: PAGE,
			slug: "sample",
			title: "Sample",
			version,
			servedVersion: version,
			viewUrl: `https://sample.example/versions/${version}/`,
			createdByUserId: ME,
		};
	if (path === "page.callTool") return { status: "ok", result: "ran" };
	return [];
};
const realTrpc = await import("renderer/lib/cloud-trpc");
const { cloudTrpc } = realTrpc;
mock.module("renderer/lib/cloud-trpc", () => ({
	...realTrpc,
	cloudTrpcClient: {
		page: { callTool: { mutate: async () => answer("page.callTool") } },
	},
}));

const { QueryClient } = await import("@tanstack/react-query");
const { observable } = await import("@trpc/server/observable");
const { act, cleanup, render, waitFor } = await import(
	"@testing-library/react"
);
const { PageViewer } = await import("./PageViewer");

const link: TRPCLink<AppRouter> = () => (call) =>
	observable((observer) => {
		observer.next({ result: { data: answer(call.op.path) } } as never);
		observer.complete();
	});

afterEach(() => {
	cleanup();
	frame = null;
	version = 1;
	called = [];
	replaced.length = 0;
});

function open(isShown: boolean) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
	});
	const client = cloudTrpc.createClient({ links: [link] });
	const at = (shown: boolean) => (
		<cloudTrpc.Provider client={client} queryClient={queryClient}>
			<PageViewer
				slug="sample"
				pageId={PAGE}
				commentsEnabled={false}
				onCommentsEnabledChange={() => {}}
				isShown={shown}
				onReplaced={(before) => replaced.push(before)}
			/>
		</cloudTrpc.Provider>
	);
	const view = render(at(isShown));
	return { view, show: (shown: boolean) => view.rerender(at(shown)) };
}

test("a page in a tab the user hasn't opened loads without the user in it, and the user joins when it shows", async () => {
	const { view, show } = open(false);
	const drawn = await view.findByTestId("frame");
	expect(frame?.presenceUrl).toBeUndefined();
	show(true);
	expect(frame?.presenceUrl).toBeDefined();
	expect(view.getByTestId("frame")).toBe(drawn);
	show(false);
	expect(frame?.presenceUrl).toBeUndefined();
});

test("its tool calls wait for the user's first look", async () => {
	const { view, show } = open(false);
	await view.findByTestId("frame");
	const call = frame?.toolHost?.callTool({ plugin: "p", tool: "t", args: {} });
	await act(() => Bun.sleep(30));
	expect(called).not.toContain("page.callTool");
	show(true);
	expect(await call).toEqual({ status: "ok", result: "ran" } as never);
});

test("a version published while it was hidden is there when the user looks", async () => {
	const { view, show } = open(false);
	await view.findByTestId("frame");
	version = 2;
	show(true);
	await waitFor(() => expect(frame?.src).toContain("/versions/2/"));
	expect(replaced).toEqual([1]);
});

test("a version published while the user reads takes the page's place", async () => {
	const { view } = open(true);
	await view.findByTestId("frame");
	version = 2;
	await act(async () => frame?.onPublished?.());
	await waitFor(() => expect(frame?.src).toContain("/versions/2/"));
	expect(replaced).toEqual([1]);
});

test("a page the user opens himself asks for its address once", async () => {
	const { view } = open(true);
	await view.findByTestId("frame");
	await act(() => Bun.sleep(30));
	expect(called.filter((path) => path === "page.pull")).toHaveLength(1);
});
