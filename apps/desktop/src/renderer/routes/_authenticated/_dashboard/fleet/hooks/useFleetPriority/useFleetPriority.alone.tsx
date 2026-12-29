// Not a .test file: its module mocks would reach every other test in the
// process, so fleet/check.sh runs it by path, alone.
import { beforeEach, expect, jest, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();

interface Row {
	id: string;
	hostId: string;
	name: string;
	tags: string[];
}
type Answer = { name: string; tags: string[] } | null;

const ID = "ab-12";
/** What the Mac last said, and what a change being sent shows over it. */
let row: Row;
let held: Partial<Row>[];
let sent: string[];
let folderFails: false | "refused" | "no transaction";
let toasts: string[];
let waiting: {
	resolve: (answer: Answer) => void;
	reject: (error: Error) => void;
} | null;

const refusal = () => Promise.reject(new Error("refused"));
interface ToastOptions {
	id?: string;
	description?: string;
}
/** The toast on screen, which an update merges into, as sonner does. */
let toastShown: ToastOptions;
const note = (kind: string) => (title: string, options?: ToastOptions) => {
	toasts.push(`${kind}: ${title}`);
	toastShown = { ...toastShown, ...options };
	expect(options?.id).toBe(`fleet-priority-${ID}`);
};

mock.module("@superset/ui/sonner", () => ({
	toast: {
		success: note("success"),
		error: note("error"),
		loading: note("loading"),
		dismiss: () => toasts.push("dismiss"),
	},
}));
mock.module("renderer/lib/trpc-client", () => ({
	electronTrpcClient: {
		window: {
			getFleetHosts: { query: async () => ({ host: { name: "Studio32" } }) },
			setFleetPriority: {
				mutate: ({ level }: { level: string }) => {
					sent.push(level);
					// As the main process does: a new change stops the one before it.
					waiting?.resolve(null);
					return new Promise<Answer>((resolve, reject) => {
						waiting = { resolve, reject };
					});
				},
			},
		},
	},
}));
mock.module(
	"renderer/routes/_authenticated/hooks/useOptimisticActions",
	() => ({
		useOptimisticActions: () => ({
			v2Workspaces: {
				updateWorkspace: (_: string, patch: Partial<Row>) => {
					sent.push(`folder ${patch.tags?.join() ?? ""}`);
					row = { ...row, ...patch };
					if (folderFails === "no transaction") return undefined;
					if (folderFails) return { isPersisted: { promise: refusal() } };
					return { isPersisted: { promise: Promise.resolve() } };
				},
			},
		}),
	}),
);
const cache = {
	// As in the app: the patch goes into the row, and release leaves it there.
	holdWorkspace: (from: Row, patch: Partial<Row>) => {
		row = { ...from, ...patch };
		held.push(patch);
		return () => {
			held = held.filter((one) => one !== patch);
		};
	},
	upsertWorkspace: (next: Row) => {
		row = next;
	},
	invalidateHost: () => {
		sent.push("refetch");
	},
};
const shown = () => Object.assign({ ...row }, ...held) as Row;
const read = () => ({ workspaces: [shown()], cache });
mock.module(
	"renderer/routes/_authenticated/providers/HostWorkspacesProvider",
	() => ({ useHostWorkspacesReader: () => read }),
);

const { renderHook } = await import("@testing-library/react");
const { useFleetPriority } = await import("./useFleetPriority");
const { result } = renderHook(() => useFleetPriority());
const press = (action: "urgent" | "high" | "pinned") =>
	result.current(ID, action);
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

/** A press, and what shows once its Mac has taken eight seconds. */
async function slowPress(action: "urgent" | "pinned") {
	jest.useFakeTimers();
	const run = press(action);
	jest.advanceTimersByTime(8_000);
	jest.useRealTimers();
	await settle();
	return { run };
}

beforeEach(() => {
	row = { id: ID, hostId: "host", name: "👀 🐦 Post", tags: ["👀 review"] };
	sent = [];
	toasts = [];
	toastShown = {};
	waiting = null;
	held = [];
	folderFails = false;
});

test("a new mark replaces the one waiting for its Mac", async () => {
	const first = press("urgent");
	await settle();
	const second = press("high");
	await settle();
	expect(shown().name).toStartWith("⭐ ");
	expect(sent).toEqual(["urgent", "high"]);
	waiting?.resolve({ name: "⭐ 👀 🐦 Post", tags: ["📌 Pinned"] });
	await Promise.all([first, second]);
	expect(row.name).toBe("⭐ 👀 🐦 Post");
	expect(toasts).toEqual(["success: Marked important"]);
});

test("the same mark again, while waiting, takes it off", async () => {
	const first = press("urgent");
	await settle();
	const second = press("urgent");
	await settle();
	expect(sent).toEqual(["urgent", "normal"]);
	waiting?.resolve({ name: "👀 🐦 Post", tags: [] });
	await Promise.all([first, second]);
	expect(toasts).toEqual(["success: No longer urgent"]);
});

test("the last of three quick presses is the one that lands", async () => {
	const presses = [press("urgent"), press("high"), press("urgent")];
	await settle();
	expect(sent.at(-1)).toBe("urgent");
	waiting?.resolve({ name: "🚨 👀 🐦 Post", tags: ["📌 Pinned"] });
	await Promise.all(presses);
	expect(row.name).toBe("🚨 👀 🐦 Post");
	expect(held).toEqual([]);
	expect(toasts).toEqual(["success: Marked urgent"]);
});

test("a pin waits for the mark before it", async () => {
	row = { ...row, name: "🚨 👀 🐦 Post", tags: ["📌 pinned"] };
	const unpin = press("pinned");
	await settle();
	const pin = press("pinned");
	await settle();
	expect(sent).toEqual(["normal"]);
	waiting?.resolve({ name: "👀 🐦 Post", tags: ["📌 Pinned"] });
	await Promise.all([unpin, pin]);
	expect(sent).toEqual(["normal", "folder 👀 review", "folder 📌 pinned"]);
	expect(toasts).toEqual(["success: Unpinned", "success: Pinned"]);
});

test("a pin after an unpin that failed doesn't unpin the row", async () => {
	row = { ...row, name: "🚨 👀 🐦 Post", tags: ["📌 pinned"] };
	const unpin = press("pinned");
	await settle();
	const pin = press("pinned");
	waiting?.reject(new Error("Studio32 didn't answer for 5 minutes."));
	await Promise.all([unpin, pin]);
	expect(sent).toEqual(["normal", "refetch"]);
	expect(toasts).toEqual(["error: Couldn't set priority"]);
});

test("a change replaced from another window reads the row again", async () => {
	const only = press("urgent");
	await settle();
	waiting?.resolve(null);
	await only;
	expect(sent).toEqual(["urgent", "refetch"]);
	expect(toasts).toEqual(["dismiss"]);
});

test("a Mac that never answers puts the row back and says why", async () => {
	const only = press("urgent");
	await settle();
	waiting?.reject(new Error("Studio32 didn't answer for 5 minutes."));
	await only;
	expect(shown().name).toBe("👀 🐦 Post");
	expect(sent).toEqual(["urgent", "refetch"]);
	expect(toasts).toEqual(["error: Couldn't set priority"]);
});

test("after eight seconds the toast names the Mac it waits for", async () => {
	const { run: only } = await slowPress("urgent");
	expect(toasts).toEqual(["loading: Waiting for Studio32 to answer"]);
	expect(toastShown.description).toContain("once it does");
	waiting?.resolve({ name: "🚨 👀 🐦 Post", tags: ["📌 Pinned"] });
	await only;
	expect(toasts.at(-1)).toBe("success: Marked urgent");
	expect(toastShown.description).toBeUndefined();
});

test("a failure after two marks restores the row from before both", async () => {
	const first = press("urgent");
	await settle();
	const second = press("high");
	await settle();
	waiting?.reject(new Error("Studio32 didn't confirm the change."));
	await Promise.all([first, second]);
	expect(row).toMatchObject({ name: "👀 🐦 Post", tags: ["👀 review"] });
	expect(toasts).toEqual(["error: Couldn't set priority"]);
});

test("an unpin of a row that was never pinned doesn't pin it", async () => {
	const mark = press("urgent");
	await settle();
	const unpin = press("pinned");
	await settle();
	waiting?.resolve({ name: "🐦 Post", tags: ["👀 Review"] });
	await Promise.all([mark, unpin]);
	expect(sent).toEqual(["urgent", "normal"]);
	expect(row.tags).toEqual(["👀 review"]);
	expect(toasts).toEqual(["success: Unpinned"]);
});

for (const failure of ["refused", "no transaction"] as const) {
	test(`a slow unpin whose folder write fails (${failure}) ends its toast`, async () => {
		row = { ...row, name: "🚨 👀 🐦 Post", tags: ["📌 pinned"] };
		folderFails = failure;
		const { run: unpin } = await slowPress("pinned");
		waiting?.resolve({ name: "👀 🐦 Post", tags: ["📌 Pinned"] });
		await unpin;
		expect(toasts).toEqual([
			"loading: Waiting for Studio32 to answer",
			"dismiss",
		]);
	});
}
