import { afterAll, afterEach, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { AppRouter } from "@superset/host-service/trpc";
import { workspaceTrpc } from "@superset/workspace-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TRPCClientError, type TRPCLink } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import type { ReactNode } from "react";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
const { cleanup, renderHook, waitFor } = await import("@testing-library/react");
const { useStartingAgent } = await import("./useStartingAgent");

afterEach(cleanup);
afterAll(async () => {
	if (!alreadyRegistered) await GlobalRegistrator.unregister();
});

const LONGEST = 60_000;
type Props = Partial<Parameters<typeof useStartingAgent>[0]>;

function start(answer: () => unknown, initialProps: Props = {}) {
	const link: TRPCLink<AppRouter> = () => () =>
		observable((observer) => {
			try {
				observer.next({ result: { type: "data", data: answer() } });
				observer.complete();
			} catch (error) {
				observer.error(TRPCClientError.from(error as Error));
			}
		});
	const queryClient = new QueryClient();
	const client = workspaceTrpc.createClient({ links: [link] });
	const wrapper = ({ children }: { children: ReactNode }) => (
		<QueryClientProvider client={queryClient}>
			<workspaceTrpc.Provider client={client} queryClient={queryClient}>
				{children}
			</workspaceTrpc.Provider>
		</QueryClientProvider>
	);
	return renderHook(
		(props: Props) =>
			useStartingAgent({
				workspaceId: "w",
				terminalId: "t",
				isUnreported: true,
				longestMs: LONGEST,
				...props,
			}),
		{ wrapper, initialProps },
	);
}
const launched = (ageMs: number) => () => ({
	agentId: "claude",
	prompt: "Fix the build",
	ageMs,
});

test("an agent just started stands in with its message until it reports", async () => {
	const { result, rerender } = start(launched(200));
	expect(result.current.isAskingHost).toBe(true);
	await waitFor(() => expect(result.current.agent?.agentId).toBe("claude"));
	expect(result.current.launchPrompt).toBe("Fix the build");
	rerender({ isUnreported: false });
	expect(result.current.agent).toBeNull();
	expect(result.current.launchPrompt).toBeNull();
	// It left within its first seconds, and the shell is back.
	rerender({ isUnreported: true });
	expect(result.current.agent).toBeNull();
});

test("one that takes too long leaves the pane to its terminal, once the user's box is empty", async () => {
	const { result, rerender } = start(launched(200), { staysLate: true });
	await waitFor(() => expect(result.current.agent).not.toBeNull());
	rerender({ staysLate: true, longestMs: 100 });
	expect(result.current.agent).not.toBeNull();
	rerender({ staysLate: false, longestMs: 100 });
	expect(result.current.agent).toBeNull();
});

test("one that takes too long leaves by itself", async () => {
	const { result, rerender } = start(launched(0));
	await waitFor(() => expect(result.current.agent).not.toBeNull());
	rerender({ longestMs: 300 });
	await waitFor(() => expect(result.current.agent).toBeNull());
});

test("one already late when the pane opens never stands in", async () => {
	const { result } = start(launched(LONGEST + 1), { staysLate: true });
	await waitFor(() => expect(result.current.isAskingHost).toBe(false));
	expect(result.current.agent).toBeNull();
});

test("a plain terminal, or a Mac that can't say, has none", async () => {
	const plain = start(() => null);
	const old = start(() => {
		throw new Error("No procedure found");
	});
	await waitFor(() => {
		expect(plain.result.current.isAskingHost).toBe(false);
		expect(old.result.current.isAskingHost).toBe(false);
	});
	expect(plain.result.current.agent).toBeNull();
	expect(old.result.current.agent).toBeNull();
});
