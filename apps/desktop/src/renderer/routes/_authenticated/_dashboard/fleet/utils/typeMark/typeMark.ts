import type { SessionType, WorkspaceType } from "main/lib/fleet-upkeep";
import type { IconType } from "react-icons";
import {
	LuBug,
	LuListChecks,
	LuMap,
	LuSparkles,
	LuWrench,
} from "react-icons/lu";
import { create } from "zustand";

/** One icon per type, the launcher's and the phone's. */
export const TYPE_MARKS: Record<
	SessionType,
	{ label: string; Icon: IconType }
> = {
	bug: {
		label: "Bug",
		Icon: LuBug,
	},
	feature: {
		label: "Feature",
		Icon: LuSparkles,
	},
	plan: {
		label: "Plan",
		Icon: LuMap,
	},
	upkeep: {
		label: "Upkeep",
		Icon: LuWrench,
	},
	task: {
		label: "Task",
		Icon: LuListChecks,
	},
};

interface Workspace {
	id: string;
	hostId: string | null;
}

const keyOf = ({ id, hostId }: Workspace) => `${hostId ?? ""}|${id}`;

/** Every sorted workspace's type, by the Mac it runs on and its ID. */
export const useWorkspaceTypes = create<{
	types: ReadonlyMap<string, SessionType>;
	setTypes: (types: readonly WorkspaceType[]) => void;
	typeOf: (workspace: Workspace) => SessionType | null;
}>((set, get) => ({
	types: new Map(),
	setTypes: (types) =>
		set({ types: new Map(types.map((row) => [keyOf(row), row.type])) }),
	typeOf: ({ id, hostId }) =>
		get().types.get(keyOf({ id, hostId })) ??
		get().types.get(keyOf({ id, hostId: null })) ??
		null,
}));

/** One workspace's type. A row redraws only when its own type changes. */
export function useWorkspaceType(workspace: Workspace): SessionType | null {
	return useWorkspaceTypes((state) => state.typeOf(workspace));
}
