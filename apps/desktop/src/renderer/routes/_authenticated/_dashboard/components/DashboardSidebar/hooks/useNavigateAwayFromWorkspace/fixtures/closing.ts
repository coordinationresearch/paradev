import { beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();

let openId = "";
let opened: string | null = null;
let hostRows: { id: string }[] = [];
const DASHBOARD = "renderer/routes/_authenticated/_dashboard";
mock.module("@tanstack/react-router", () => ({ useNavigate: () => () => {} }));
mock.module("renderer/hooks/useMatchRoute", () => ({
	useMatchRoute: () => () => ({ workspaceId: openId }),
}));
mock.module("renderer/hooks/useActiveOrganizationId", () => ({
	useActiveOrganizationId: () => null,
}));
mock.module("renderer/hooks/useCloudWorkspaces", () => ({
	useCloudWorkspaces: () => ({ workspaces: [] }),
}));
mock.module("renderer/lib/auth-client", () => ({
	authClient: { useSession: () => ({ data: null }) },
}));
mock.module(
	"renderer/routes/_authenticated/providers/CollectionsProvider",
	() => ({ useCollections: () => ({}) }),
);
mock.module(
	"renderer/routes/_authenticated/providers/HostWorkspacesProvider",
	() => ({
		useHostWorkspaces: () => ({ workspaces: hostRows, isReady: true }),
	}),
);
mock.module("renderer/routes/_authenticated/utils/workspaceTagFolders", () => ({
	useTagFolderContext: () => ({}),
}));
mock.module("../../../utils/getFlattenedWorkspaceIds", () => ({
	getFlattenedWorkspaceIds: () => hostRows.map(({ id }) => id),
}));
mock.module(`${DASHBOARD}/utils/workspace-navigation`, () => ({
	navigateToWorkspace: async (id: string) => {
		opened = id;
	},
}));
const { renderHook } = await import("@testing-library/react");
const { useNavigateAwayFromWorkspace } = await import(
	"../useNavigateAwayFromWorkspace"
);
const { useRowPlacesStore } = await import(
	"renderer/routes/_authenticated/_dashboard/fleet/utils/rowPlaces"
);
const { useShownOrderStore } = await import(
	"renderer/routes/_authenticated/_dashboard/fleet/utils/shownOrder"
);

const places = () => useRowPlacesStore.getState();
const close = (id: string) => {
	openId = id;
	places().opened(id);
	const { result } = renderHook(() => useNavigateAwayFromWorkspace());
	result.current.navigateAwayFromWorkspace(id);
	return [opened, places().places[0]?.section];
};

beforeEach(() => {
	opened = null;
	// Each project holds one row of Queue, among others that aren't in it.
	const rows = ["x1", "q1", "x2", "y1", "q2", "y2", "z1", "q3", "z2"];
	hostRows = rows.map((id) => ({ id }));
	useShownOrderStore.getState().setRows(
		rows.map((id, at) => ({
			id,
			projectId: `project-${Math.floor(at / 3)}`,
			folderId: null,
			folded: false,
		})),
	);
	useRowPlacesStore.setState({ places: [], openId: null });
	places().setCopies("queue", ["q1", "q2", "q3"]);
});

test("closing the open session from Queue opens the row above it in Queue", () => {
	places().enter("queue", "q2");
	expect(close("q2")).toEqual(["q1", "queue"]);
});

test("closing the first row of Queue opens the one below it", () => {
	places().enter("queue", "q1");
	expect(close("q1")).toEqual(["q2", "queue"]);
});

test("closing it from its project stays in the project", () => {
	places().enter("lanes", "q2");
	expect(close("q2")).toEqual(["y1", "lanes"]);
});

test("closing the last session in Queue goes on in its project", () => {
	places().setCopies("queue", ["q2"]);
	places().enter("queue", "q2");
	expect(close("q2")).toEqual(["y1", "lanes"]);
});

test("closing one the user answered goes on from where its row was", () => {
	places().setCopies("queue", ["q1", "q2", "q3"], new Set(["q1", "q2"]));
	places().enter("queue", "q2");
	places().setCopies("queue", ["q1", "q3", "q2"], new Set(["q1"]));
	expect(close("q2")).toEqual(["q1", "queue"]);
});

test("closing one the user wrote to from Recent goes on from where its row was", () => {
	places().setCopies("recent", ["q1", "q2", "q3"], undefined, {});
	places().enter("recent", "q3");
	places().setCopies("recent", ["q3", "q1", "q2"], undefined, { q3: 1 });
	expect(close("q3")).toEqual(["q2", "recent"]);
});
