// Fleet: a workspace the user closes stays closed. Runs alone (fleet/check.sh), since
// its module mocks would reach every other test file in the same process.
import { afterEach, beforeEach, expect, jest, mock, test } from "bun:test";
import {
	focusManager,
	QueryClient,
	QueryClientProvider,
} from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { HostWorkspaceRow } from "./useHostWorkspaces.utils";

const HOST = "mac-1";
const ORG = "org-1";

type Listener = (id: string, event: unknown) => void;
const listeners = new Set<Listener>();
let answers: Array<(rows: HostWorkspaceRow[]) => void> = [];
let failing = false;
/** The list from an earlier run of the app, and each list saved since. */
let remembered: Promise<HostWorkspaceRow[]> | undefined;
let saves: string[][] = [];

const hosts = [{ organizationId: ORG, machineId: HOST, isOnline: true }];
const bus = {
	on: (_type: string, _id: string, listener: Listener) => {
		listeners.add(listener);
		return () => listeners.delete(listener);
	},
	getConnectionStatus: () => ({ state: "open" }),
	subscribeConnectionStatus: () => () => {},
	retain: () => () => {},
};
const session = { data: { user: { id: "me" } } };
const sandboxAccess = { targets: [], isReady: true };

mock.module("idb-keyval", () => ({
	get: async () => remembered,
	set: async (_key: string, rows: HostWorkspaceRow[]) => {
		saves.push(rows.map((row) => row.id));
	},
}));
mock.module("@tanstack/react-router", () => ({ useParams: () => ({}) }));
mock.module("renderer/hooks/known-hosts/useKnownHosts", () => ({
	useKnownHosts: () => ({ hosts, organizationId: ORG, settled: true }),
}));
mock.module("renderer/hooks/useRelayUrl", () => ({
	useRelayUrl: () => "http://relay",
}));
mock.module("renderer/lib/auth-client", () => ({
	authClient: { useSession: () => session },
}));
mock.module("renderer/lib/host-event-bus", () => ({
	getHostEventBus: () => bus,
}));
mock.module("renderer/lib/host-service-client", () => ({
	getHostServiceClientByUrl: () => ({
		workspace: {
			list: {
				query: () =>
					failing
						? Promise.reject(new Error("relay dropped"))
						: new Promise<HostWorkspaceRow[]>((resolve) =>
								answers.push(resolve),
							),
			},
		},
	}),
}));
mock.module(
	"renderer/routes/_authenticated/providers/LocalHostServiceProvider",
	() => ({
		useLocalHostService: () => ({ activeHostUrl: null, machineId: "here" }),
	}),
);
mock.module(
	"renderer/routes/_authenticated/providers/SandboxAccessProvider",
	() => ({ useSandboxAccess: () => sandboxAccess }),
);

const { act, cleanup, renderHook } = await import("@testing-library/react");
const { useHostWorkspacesSource } = await import("./useHostWorkspaces");
const { toHostWorkspaceRow } = await import("./useHostWorkspaces.utils");

const CLOSED = { archivedAt: 5, archiveReason: "user" } as const;

const row = (id: string, over: Partial<HostWorkspaceRow> = {}) =>
	({
		id,
		organizationId: ORG,
		projectId: "p",
		hostId: HOST,
		name: id,
		branch: id,
		type: "worktree",
		createdByUserId: "me",
		taskId: null,
		tags: [],
		createdAt: new Date(1),
		updatedAt: new Date(1),
		lastActivityAt: null,
		archivedAt: null,
		archiveReason: null,
		worktreePath: `/tmp/${id}`,
		worktreeExists: true,
		...over,
	}) as HostWorkspaceRow;

const changed = (over: Partial<HostWorkspaceRow> & { id: string }) => ({
	eventType: "updated",
	workspace: {
		...row(over.id, over),
		createdAt: 1,
		updatedAt: 2,
		...over,
	},
});

const flush = () => act(() => new Promise<void>((r) => setTimeout(r, 5)));
const until = async (done: () => boolean) => {
	for (let i = 0; i < 100 && !done(); i += 1) await flush();
	expect(done()).toBe(true);
	await flush();
};
/** Answers each list fetch in flight, a restarted one too, until none is left. */
const answer = async (rows: HostWorkspaceRow[]) => {
	await until(() => {
		for (const resolve of answers.splice(0)) resolve(rows);
		return client.isFetching() === 0;
	});
};
const emit = (event: ReturnType<typeof changed>) =>
	act(() => {
		for (const listener of listeners) listener(event.workspace.id, event);
	});

let client: QueryClient;
function mount() {
	const wrapper = ({ children }: { children: ReactNode }) => (
		<QueryClientProvider client={client}>{children}</QueryClientProvider>
	);
	const hook = renderHook(() => useHostWorkspacesSource(), { wrapper });
	return {
		open: () => hook.result.current.workspaces.map((w) => w.id),
		cache: () => hook.result.current.cache,
		find: (id: string) => hook.result.current.findWorkspace(id),
		rename: (id: string, name: string) => {
			const item = hook.result.current.findWorkspace(id);
			if (!item) throw new Error(`no ${id}`);
			return hook.result.current.cache.holdWorkspace(toHostWorkspaceRow(item), {
				name,
			});
		},
		/** Closes it on screen; call the result once the host has answered. */
		close: (id: string) => {
			const item = hook.result.current.findWorkspace(id);
			if (!item) throw new Error(`no ${id}`);
			return hook.result.current.cache.holdWorkspace(
				toHostWorkspaceRow(item),
				CLOSED,
			);
		},
		/** A list fetch now in flight: the host has read its rows. */
		refetch: async () => {
			act(() => void hook.result.current.cache.refetchAll());
			await until(() => answers.length > 0);
		},
	};
}

beforeEach(() => {
	client = new QueryClient();
	answers = [];
	failing = false;
	remembered = undefined;
	saves = [];
});
afterEach(() => {
	focusManager.setFocused(undefined);
	cleanup();
	client.clear();
	listeners.clear();
	jest.useRealTimers();
});

async function mounted(...ids: string[]) {
	const app = mount();
	await answer(ids.map((id) => row(id)));
	expect(app.open()).toEqual(ids);
	return app;
}

test("a list read before a close can't reopen the workspace", async () => {
	const app = await mounted("a", "b");
	await app.refetch();
	const hostAnswered = app.close("a");
	emit(changed({ id: "a", ...CLOSED }));
	hostAnswered();

	await answer([row("a"), row("b")]);
	expect(app.open()).toEqual(["b"]);
});

test("two closes in a row both stick", async () => {
	const app = await mounted("a", "b", "c");
	await app.refetch();
	app.close("a")();
	await answer([row("a"), row("b"), row("c")]);
	expect(app.open()).toEqual(["b", "c"]);

	await app.refetch();
	app.close("b")();
	await answer([row("a", CLOSED), row("b"), row("c")]);
	expect(app.open()).toEqual(["c"]);
});

test("a list or live update from before the host commits a close can't reopen it", async () => {
	const app = await mounted("a", "b");
	const hostAnswered = app.close("a");
	await app.refetch();
	emit(changed({ id: "a", name: "renamed" }));
	await answer([row("a"), row("b")]);
	expect(app.open()).toEqual(["b"]);

	await app.refetch(); // still before the host's answer
	hostAnswered();
	await answer([row("a"), row("b")]);
	expect(app.open()).toEqual(["b"]);
	expect(app.cache().hasLiveTargets).toBe(true);
});

test("the next list still has the last word", async () => {
	const app = await mounted("a", "b");
	app.close("a")();
	await app.refetch();
	await answer([row("a"), row("b")]); // reopened elsewhere, its update missed
	expect(app.open()).toEqual(["a", "b"]);
});

test("a row deleted or created during a fetch stays that way", async () => {
	const app = await mounted("a", "b");
	await app.refetch();
	act(() => app.cache().removeWorkspace(HOST, "a"));
	emit(changed({ id: "new" }));
	await answer([row("a"), row("b")]);
	expect(app.open()).toEqual(["b", "new"]);
});

test("a busy workspace still learns its worktree is gone", async () => {
	const app = await mounted("a");
	await app.refetch();
	emit(changed({ id: "a", name: "busy" }));
	await answer([row("a", { worktreeExists: false })]);
	const item = app.find("a");
	expect(item?.name).toBe("busy");
	expect(item?.worktreeExists).toBe(false);
});

test("the newer of two renames wins, whichever the host answers first", async () => {
	const app = await mounted("a");
	const first = app.rename("a", "first");
	const second = app.rename("a", "second");
	second();
	emit(changed({ id: "a", name: "second" }));
	await flush();
	expect(app.find("a")?.name).toBe("second");
	first();
	await flush();
	expect(app.find("a")?.name).toBe("second");
});

/** Fake time, with promises settled after each step. */
const tick = (ms: number) =>
	act(async () => {
		jest.advanceTimersByTime(ms);
		for (let i = 0; i < 20; i += 1) await Promise.resolve();
	});

test("a failed list check recovers while the user's in another app", async () => {
	jest.useFakeTimers();
	mount();
	await tick(10);
	for (const resolve of answers.splice(0)) resolve([row("a")]);
	await tick(10);

	focusManager.setFocused(false);
	failing = true;
	await tick(30_000); // fails, and its retry waits for focus
	await tick(5_000);
	failing = false;
	await tick(30_000);
	expect(answers.length).toBe(1);
});

test("constant live updates don't stop the 30 s list check", async () => {
	jest.useFakeTimers();
	mount();
	await tick(10);
	for (const resolve of answers.splice(0)) resolve([row("a")]);
	await tick(10);

	for (let second = 0; second < 31; second += 1) {
		emit(changed({ id: "a", name: `a ${second}` }));
		await tick(1_000);
	}
	expect(answers.length).toBe(1);
});

/** Opened while its Mac was away: the remembered workspaces, and no list yet. */
async function openedFromMemory(...ids: string[]) {
	remembered = Promise.resolve(ids.map((id) => row(id)));
	const app = mount();
	await until(() => app.open().length === ids.length);
	expect(answers.length).toBe(1);
	return app;
}
const answerOnce = async (rows: HostWorkspaceRow[]) => {
	expect(answers.length).toBe(1);
	answers.splice(0)[0]?.(rows);
	await flush();
};

test("updates before the first list leave the remembered workspaces alone", async () => {
	let hydrate = (_rows: HostWorkspaceRow[]) => {};
	remembered = new Promise((resolve) => {
		hydrate = resolve;
	});
	const app = mount();
	await flush();
	emit(changed({ id: "a", name: "busy" }));
	emit(changed({ id: "b", name: "busy" }));
	await flush();
	hydrate([row("a"), row("b"), row("c")]);
	await flush();
	expect(app.open()).toEqual(["a", "b", "c"]);
	expect(saves).toEqual([]);

	await answer([row("a"), row("b")]); // c was closed while the Mac was away
	expect(app.open()).toEqual(["a", "b"]);
});

test("updates during the first list never restart it, and cause one more", async () => {
	const app = await openedFromMemory("a");
	for (let i = 0; i < 5; i += 1) emit(changed({ id: "a", name: `a ${i}` }));
	await flush();
	await answerOnce([row("a", { name: "old" })]);
	await until(() => answers.length === 1);
	await answerOnce([row("a", { name: "a 4" })]);
	await until(() => app.find("a")?.name === "a 4");
	expect(answers.length).toBe(0);
});

test("a close on a Mac that hasn't answered hides only that workspace", async () => {
	const app = await openedFromMemory("a", "b");
	const hostAnswered = app.close("a");
	await flush();
	expect(app.open()).toEqual(["b"]);
	expect(saves).toEqual([]);

	await answer([row("a"), row("b")]); // read before the close
	expect(app.open()).toEqual(["b"]);
	hostAnswered();
});

test("a workspace added and taken back before the first list leaves nothing", async () => {
	const app = await openedFromMemory("a");
	act(() => app.cache().upsertWorkspace(row("new")));
	expect(app.open()).toEqual(["a", "new"]);
	act(() => app.cache().removeWorkspace(HOST, "new"));
	expect(app.open()).toEqual(["a"]);
	expect(saves).toEqual([]);
});
