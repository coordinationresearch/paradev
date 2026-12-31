import { afterAll, afterEach, expect, spyOn, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { AppRouter } from "@superset/host-service/trpc";
import { workspaceTrpc } from "@superset/workspace-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TRPCClientError, type TRPCLink } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import type { ReactNode } from "react";
import type { RestorableSession } from "./useRestoreSessions";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
const { act, cleanup, renderHook, waitFor } = await import(
	"@testing-library/react"
);
const { toast } = await import("@superset/ui/sonner");
const { useRestoreSessions } = await import("./useRestoreSessions");

const failure = spyOn(toast, "error").mockImplementation(() => 0);

afterEach(() => {
	cleanup();
	failure.mockClear();
});
afterAll(async () => {
	failure.mockRestore();
	if (!alreadyRegistered) await GlobalRegistrator.unregister();
});

function died(terminalId: string, diedLast = true): RestorableSession {
	return {
		terminalId,
		agentSessionId: `chat-${terminalId}`,
		agentLabel: "Claude",
		endedAt: 1,
		diedLast,
	};
}

const NEVER = Symbol("never answers");

function openEmpty({
	sessions,
	resume = () => ({ resumed: true, terminalId: "new", label: "Claude" }),
	...options
}: {
	sessions: () => unknown;
	resume?: (terminalId: string) => unknown;
	autoResume?: boolean;
	longestLookMs?: number;
	longestResumeMs?: number;
}) {
	const resumed: string[] = [];
	const link: TRPCLink<AppRouter> =
		() =>
		({ op }) =>
			observable((observer) => {
				try {
					let data: unknown;
					if (op.path === "terminalAgents.resume") {
						const { terminalId } = op.input as { terminalId: string };
						resumed.push(terminalId);
						data = resume(terminalId);
					} else data = sessions();
					if (data === NEVER) return;
					observer.next({ result: { type: "data", data } });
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
	return {
		resumed,
		queryClient,
		...renderHook(
			() => useRestoreSessions("w", { autoResume: true, ...options }),
			{ wrapper },
		),
	};
}

test("every session that died with the workspace comes back by itself, once", async () => {
	const { result, resumed } = openEmpty({
		sessions: () => [died("t1"), died("t2")],
	});
	await waitFor(() => expect(resumed).toEqual(["t1", "t2"]));
	await waitFor(() => expect(result.current.restoring?.terminalId).toBe("t1"));
	await act(() => new Promise((done) => setTimeout(done, 20)));
	expect(resumed).toEqual(["t1", "t2"]);
});

test("one that can't come back says so while another is still coming, and its row tries again", async () => {
	let fails = true;
	const { result, resumed } = openEmpty({
		sessions: () => [died("t1"), died("t2")],
		resume: (terminalId) => {
			if (terminalId === "t1") return NEVER;
			if (fails) throw new Error("no room");
			return { resumed: true, terminalId: "new", label: "Claude" };
		},
	});
	await waitFor(() => expect(failure).toHaveBeenCalledTimes(1));
	expect(result.current.restoring?.terminalId).toBe("t1");
	expect(resumed).toEqual(["t1", "t2"]);
	fails = false;
	await act(() => result.current.restore(died("t2")));
	expect(resumed).toEqual(["t1", "t2", "t2"]);
	expect(failure).toHaveBeenCalledTimes(1);
});

test("a workspace emptied on purpose stays empty, with a row for the session that died before", async () => {
	const { result, resumed } = openEmpty({
		sessions: () => [died("t1", false)],
	});
	await waitFor(() => expect(result.current.sessions).toHaveLength(1));
	expect(result.current.restoring).toBeNull();
	expect(resumed).toEqual([]);
});

test("a workspace that had a tab this visit only offers the row", async () => {
	const { result, resumed } = openEmpty({
		sessions: () => [died("t1")],
		autoResume: false,
	});
	await waitFor(() => expect(result.current.sessions).toHaveLength(1));
	expect(result.current.restoring).toBeNull();
	expect(resumed).toEqual([]);
});

test("a session marked dead later comes back too", async () => {
	const sessions = [died("t1")];
	const { queryClient, resumed } = openEmpty({
		sessions: () => [...sessions],
		resume: () => NEVER,
	});
	await waitFor(() => expect(resumed).toEqual(["t1"]));
	sessions.push(died("t2"));
	await act(() => queryClient.refetchQueries());
	await waitFor(() => expect(resumed).toEqual(["t1", "t2"]));
});

test("a host too old to answer never holds the page", async () => {
	const { result } = openEmpty({
		sessions: () => {
			throw new Error("No procedure found");
		},
	});
	await waitFor(() => expect(result.current.isLooking).toBe(false));
	expect(result.current.sessions).toEqual([]);
});

test("a host that never answers doesn't hold the page either", async () => {
	const { result } = openEmpty({ sessions: () => NEVER, longestLookMs: 50 });
	expect(result.current.isLooking).toBe(true);
	await waitFor(() => expect(result.current.isLooking).toBe(false));
});

test("a resume that never answers gives the page back, with its row", async () => {
	const { result } = openEmpty({
		sessions: () => [died("t1")],
		resume: () => NEVER,
		longestResumeMs: 200,
	});
	await waitFor(() => expect(result.current.restoring).not.toBeNull());
	await waitFor(() => expect(result.current.restoring).toBeNull());
	expect(result.current.sessions).toHaveLength(1);
});
