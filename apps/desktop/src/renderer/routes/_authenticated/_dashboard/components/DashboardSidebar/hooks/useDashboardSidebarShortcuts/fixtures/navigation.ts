import { afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type {
	DashboardSidebarProject,
	DashboardSidebarWorkspace,
} from "../../../types";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;
const hotkeys = new Map<string, () => void>();
let currentWorkspaceId: string | null = null;
let destinationWorkspaceId: string | null = null;
const navigate = mock(
	async ({ params }: { params: { workspaceId: string } }) => {
		destinationWorkspaceId = params.workspaceId;
	},
);
const router = {
	navigate,
	buildLocation: ({ params }: { params: { workspaceId: string } }) => ({
		pathname: `/workspace/${params.workspaceId}`,
	}),
	history: { subscribe: () => () => {} },
	matchRoute: () =>
		currentWorkspaceId ? { workspaceId: currentWorkspaceId } : false,
	get state() {
		return {
			isLoading: false,
			matches: [
				{ status: "success", params: { workspaceId: destinationWorkspaceId } },
			],
		};
	},
};
const frames: FrameRequestCallback[] = [];
const originalFrame = globalThis.requestAnimationFrame;
const expandProject = mock(() => {});
const expandSection = mock(() => {});
mock.module("renderer/hotkeys", () => ({
	useHotkey: (id: string, callback: () => void) => hotkeys.set(id, callback),
}));
mock.module("@tanstack/react-router", () => ({
	useRouter: () => router,
	useRouterState: () => "",
}));
mock.module(
	"renderer/routes/_authenticated/hooks/useDashboardSidebarState",
	() => ({
		useDashboardSidebarState: () => ({
			expandProject,
			expandSection,
		}),
	}),
);
const { act, cleanup, renderHook } = await import("@testing-library/react");
const { useDashboardSidebarShortcuts } = await import(
	"../useDashboardSidebarShortcuts"
);
const { useDeletingWorkspacesStore } = await import(
	"renderer/routes/_authenticated/_dashboard/stores/deletingWorkspacesStore"
);
const { useRowPlacesStore } = await import(
	"renderer/routes/_authenticated/_dashboard/fleet/utils/rowPlaces"
);
const { useSidebarLaneOrderStore } = await import(
	"renderer/stores/sidebar-lane-order"
);
const { useSidebarSectionsCollapseStore } = await import(
	"renderer/stores/sidebar-sections-collapse"
);

function workspace(
	id: string,
	projectId: string | null,
	isPinned = false,
): DashboardSidebarWorkspace {
	return {
		id,
		projectId,
		isPinned,
		hostId: "host",
		hostType: "local-device",
		type: projectId ? "worktree" : "session",
		hostIsOnline: true,
		accentColor: null,
		name: id,
		branch: "main",
		pullRequest: null,
		repoUrl: null,
		branchExistsOnRemote: false,
		previewUrl: null,
		needsRebase: null,
		behindCount: null,
		createdAt: new Date(0),
		updatedAt: new Date(0),
		lastActivityAt: null,
		taskId: null,
		pendingTransaction: null,
		isMine: null,
		creator: null,
		sandbox: null,
	};
}
const pinnedWorkspaces = [
	workspace("pinned-project", "project", true),
	workspace("pinned-session", null, true),
];
const sessions = [workspace("session", null)];
const groups: DashboardSidebarProject[] = [
	{
		id: "project",
		name: "Project",
		githubOwner: null,
		githubRepoName: null,
		iconUrl: null,
		color: null,
		createdAt: new Date(0),
		updatedAt: new Date(0),
		isCollapsed: true,
		groupId: null,
		children: [
			{
				type: "workspace",
				workspace: workspace("project-workspace", "project"),
			},
		],
	},
];

beforeEach(() => {
	currentWorkspaceId = null;
	destinationWorkspaceId = null;
	frames.length = 0;
	globalThis.requestAnimationFrame = (callback) => frames.push(callback);
	hotkeys.clear();
	navigate.mockClear();
	expandProject.mockClear();
	expandSection.mockClear();
	useDeletingWorkspacesStore.setState({ deletingIds: new Set() });
	useRowPlacesStore.setState({
		copies: { priority: [], recent: [], queue: [] },
		lanes: [],
		asking: {
			priority: new Set(),
			recent: new Set(),
			queue: new Set(),
			lanes: new Set(),
		},
		openId: null,
		openedAt: 0,
		places: [],
	});
	useSidebarLaneOrderStore.setState({
		order: ["pinned", "workspaces", "sessions"],
	});
	useSidebarSectionsCollapseStore.setState({
		collapsed: {
			channels: false,
			cloud: false,
			devs: false,
			pinned: false,
			sessions: false,
			workspaces: false,
		},
	});
});
afterEach(() => {
	cleanup();
	globalThis.requestAnimationFrame = originalFrame;
});

async function flushNavigationEffects() {
	await act(async () => {
		await Promise.resolve();
		const tasks: (() => void)[] = [];
		const originalTimeout = globalThis.setTimeout;
		globalThis.setTimeout = ((callback: () => void) => {
			tasks.push(callback);
			return 1;
		}) as unknown as typeof setTimeout;
		try {
			for (const callback of frames.splice(0)) callback(0);
		} finally {
			globalThis.setTimeout = originalTimeout;
		}
		for (const callback of tasks) callback();
		await Promise.resolve();
	});
}

function press(id: string) {
	const callback = hotkeys.get(id);
	expect(callback).toBeDefined();
	act(() => callback?.());
}
function expectTarget(workspaceId: string) {
	expect(navigate).toHaveBeenLastCalledWith(
		expect.objectContaining({
			to: "/workspace/$workspaceId",
			params: { workspaceId },
		}),
	);
}

test.each([
	["NEXT_WORKSPACE", "pinned-project", "pinned-session"],
	["NEXT_WORKSPACE", "pinned-session", "project-workspace"],
	["NEXT_WORKSPACE", "project-workspace", "session"],
	["NEXT_WORKSPACE", "session", "pinned-project"],
	["PREV_WORKSPACE", "pinned-session", "pinned-project"],
	["PREV_WORKSPACE", "project-workspace", "pinned-session"],
	["PREV_WORKSPACE", "session", "project-workspace"],
	["PREV_WORKSPACE", "pinned-project", "session"],
])("%s from %s follows sidebar order to %s", (key, from, to) => {
	currentWorkspaceId = from;
	renderHook(() =>
		useDashboardSidebarShortcuts(groups, sessions, [], { pinnedWorkspaces }),
	);
	press(key);
	expectTarget(to);
});

test("navigates when every workspace is pinned and reveals collapsed pins", async () => {
	currentWorkspaceId = "pinned-project";
	useSidebarSectionsCollapseStore.getState().toggle("pinned");
	renderHook(() =>
		useDashboardSidebarShortcuts([], [], [], { pinnedWorkspaces }),
	);
	press("NEXT_WORKSPACE");
	expectTarget("pinned-session");
	expect(useSidebarSectionsCollapseStore.getState().collapsed.pinned).toBe(
		true,
	);
	await flushNavigationEffects();
	expect(useSidebarSectionsCollapseStore.getState().collapsed.pinned).toBe(
		false,
	);
	expect(expandProject).not.toHaveBeenCalled();
});

test("leaves a collapsed Projects section collapsed for a pinned target", async () => {
	currentWorkspaceId = "project-workspace";
	useSidebarSectionsCollapseStore.setState({
		collapsed: {
			channels: false,
			cloud: false,
			devs: false,
			pinned: false,
			sessions: false,
			workspaces: true,
		},
	});
	renderHook(() =>
		useDashboardSidebarShortcuts(groups, sessions, [], { pinnedWorkspaces }),
	);
	press("PREV_WORKSPACE");
	expectTarget("pinned-session");
	await flushNavigationEffects();
	expect(useSidebarSectionsCollapseStore.getState().collapsed.workspaces).toBe(
		true,
	);
});

test("skips a pinned workspace being deleted", () => {
	currentWorkspaceId = "pinned-project";
	useDeletingWorkspacesStore.getState().markDeleting("pinned-session");
	renderHook(() =>
		useDashboardSidebarShortcuts(groups, sessions, [], { pinnedWorkspaces }),
	);
	press("NEXT_WORKSPACE");
	expectTarget("project-workspace");
});

test("pin changes update navigation", async () => {
	currentWorkspaceId = "session";
	const { rerender } = renderHook(
		({ pins }) =>
			useDashboardSidebarShortcuts(groups, sessions, [], {
				pinnedWorkspaces: pins,
			}),
		{
			initialProps: { pins: pinnedWorkspaces },
		},
	);
	rerender({ pins: [pinnedWorkspaces[0]] });
	press("NEXT_WORKSPACE");
	expectTarget("pinned-project");
	rerender({ pins: [] });
	press("NEXT_WORKSPACE");
	expectTarget("project-workspace");
	expect(expandProject).not.toHaveBeenCalled();
	await flushNavigationEffects();
	expect(expandProject).toHaveBeenCalledWith("project");
});

test.each([
	"NEXT_WORKSPACE",
	"PREV_WORKSPACE",
])("%s expands rather than toggles containers after navigation", async (key) => {
	currentWorkspaceId = "session";
	const sectionGroups: DashboardSidebarProject[] = [
		{
			...groups[0],
			children: [
				{
					type: "section",
					section: {
						id: "section",
						projectId: "project",
						createdAt: new Date(0),
						tabOrder: 0,
						color: null,
						name: "Section",
						isCollapsed: true,
						workspaces: [workspace("project-workspace", "project")],
					},
				},
			],
		},
	];
	renderHook(() => useDashboardSidebarShortcuts(sectionGroups, sessions));
	press(key);
	expectTarget("project-workspace");
	expect(expandProject).not.toHaveBeenCalled();
	expect(expandSection).not.toHaveBeenCalled();
	await flushNavigationEffects();
	expect(expandProject).toHaveBeenCalledWith("project");
	expect(expandSection).toHaveBeenCalledWith("section");
});

test.each([
	"PREV_WORKSPACE",
	"NEXT_WORKSPACE",
])("%s preserves collapse preferences when reveal is disabled", async (key) => {
	currentWorkspaceId = "session";
	renderHook(() =>
		useDashboardSidebarShortcuts(groups, sessions, [], {
			revealCollapsed: false,
		}),
	);
	press(key);
	expectTarget("project-workspace");
	await flushNavigationEffects();
	expect(expandProject).not.toHaveBeenCalled();
	expect(expandSection).not.toHaveBeenCalled();
});

test.each([
	["NEXT_WORKSPACE", "pinned-project", "session"],
	["PREV_WORKSPACE", "session", "pinned-project"],
	["NEXT_WORKSPACE", "project-workspace", "session"],
])("%s from %s passes over rows off screen and expands nothing", async (key, from, to) => {
	currentWorkspaceId = from;
	renderHook(() =>
		useDashboardSidebarShortcuts(groups, sessions, [], {
			pinnedWorkspaces,
			shownIds: new Set(["pinned-project", "session"]),
		}),
	);
	press(key);
	expectTarget(to);
	await flushNavigationEffects();
	expect(expandProject).not.toHaveBeenCalled();
	expect(expandSection).not.toHaveBeenCalled();
});

const QUEUE = ["session", "pinned-session", "project-workspace"];

test.each([
	["NEXT_WORKSPACE", "session", "pinned-session"],
	["NEXT_WORKSPACE", "pinned-session", "project-workspace"],
	["PREV_WORKSPACE", "project-workspace", "pinned-session"],
	["PREV_WORKSPACE", "pinned-session", "session"],
])("%s from %s in Queue goes to Queue's %s", (key, from, to) => {
	currentWorkspaceId = from;
	useRowPlacesStore.getState().setCopies("queue", QUEUE);
	useRowPlacesStore.getState().enter("queue", from);
	renderHook(() =>
		useDashboardSidebarShortcuts(groups, sessions, [], { pinnedWorkspaces }),
	);
	press(key);
	expectTarget(to);
	expect(useRowPlacesStore.getState().places[0]).toMatchObject({
		section: "queue",
		id: to,
	});
});

test.each([
	["NEXT_WORKSPACE", "session", "project-workspace"],
	["PREV_WORKSPACE", "project-workspace", "session"],
	["NEXT_WORKSPACE", "pinned-session", "project-workspace"],
])("%s from %s in Queue passes over a gone Mac's session", (key, from, to) => {
	currentWorkspaceId = from;
	useRowPlacesStore.getState().setCopies("queue", QUEUE);
	useRowPlacesStore.getState().enter("queue", from);
	renderHook(() =>
		useDashboardSidebarShortcuts(groups, sessions, [], {
			pinnedWorkspaces,
			goneIds: new Set(["pinned-session"]),
		}),
	);
	press(key);
	expectTarget(to);
});

test("a session clicked in its project steps on from there, not from Queue", () => {
	currentWorkspaceId = "project-workspace";
	useRowPlacesStore.getState().setCopies("queue", QUEUE);
	useRowPlacesStore.getState().enter("lanes", "project-workspace");
	renderHook(() =>
		useDashboardSidebarShortcuts(groups, sessions, [], { pinnedWorkspaces }),
	);
	press("NEXT_WORKSPACE");
	expectTarget("session");
});

test("a session answered into a closed folder steps on from where it was", () => {
	currentWorkspaceId = "a";
	const folder = (id: string, ids: string[], isCollapsed = false) => ({
		type: "section" as const,
		section: {
			id,
			projectId: "project",
			createdAt: new Date(0),
			tabOrder: 0,
			color: null,
			name: id,
			isCollapsed,
			workspaces: ids.map((row) => workspace(row, "project")),
		},
	});
	const project = (quick: string[], running: string[]) => [
		{
			...groups[0],
			isCollapsed: false,
			children: [
				folder("quick", quick),
				folder("done", ["d"]),
				folder("running", running, true),
			],
		},
	];
	const { rerender } = renderHook(
		({ projects, shown }) =>
			useDashboardSidebarShortcuts(projects, sessions, [], {
				shownIds: new Set(shown),
			}),
		{
			initialProps: {
				projects: project(["a", "b"], []),
				shown: ["a", "b", "d", "session"],
			},
		},
	);
	act(() => useRowPlacesStore.getState().enter("lanes", "a"));
	rerender({
		projects: project(["b"], ["a"]),
		shown: ["b", "d", "session"],
	});
	press("NEXT_WORKSPACE");
	expectTarget("b");
});

test("steps through the lanes in the order the user dragged them to", () => {
	currentWorkspaceId = "session";
	useSidebarLaneOrderStore.setState({
		order: ["sessions", "pinned", "workspaces"],
	});
	renderHook(() =>
		useDashboardSidebarShortcuts(groups, sessions, [], { pinnedWorkspaces }),
	);
	press("NEXT_WORKSPACE");
	expectTarget("pinned-project");
});

test("a session whose row comes after it opens is scrolled to then, and not when it moves or comes back", () => {
	currentWorkspaceId = "late";
	const inFolder = (id: string) => [
		{
			...groups[0],
			children: [
				{
					type: "section" as const,
					section: {
						id,
						projectId: "project",
						createdAt: new Date(0),
						tabOrder: 0,
						color: null,
						name: id,
						isCollapsed: true,
						workspaces: [workspace("late", "project")],
					},
				},
			],
		},
	];
	const { rerender } = renderHook(
		({ projects }) => useDashboardSidebarShortcuts(projects),
		{ initialProps: { projects: groups } },
	);
	useRowPlacesStore.setState({ openedAt: 0 });
	rerender({ projects: inFolder("quick") });
	expect(useRowPlacesStore.getState().openedAt).toBeGreaterThan(0);
	useRowPlacesStore.setState({ openedAt: 0 });
	rerender({ projects: inFolder("running") });
	rerender({ projects: groups });
	rerender({ projects: inFolder("running") });
	expect(useRowPlacesStore.getState().openedAt).toBe(0);
});
