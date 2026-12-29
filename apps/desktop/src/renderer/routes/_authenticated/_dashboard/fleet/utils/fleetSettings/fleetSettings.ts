import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { FolderStage } from "../orderSidebar";

/** The localStorage key: what the user chose in Settings, Fleet, and in clean mode's menu. Bound: one object of switches. */
export const FLEET_SETTINGS_KEY = "fleet-settings-v1";

/** What clean mode lists under Priority: one project, every project, or one list with no projects. */
export type CleanLayout = "one" | "projects" | "list";

interface FleetSettingsState {
	/** Each session row ends in the Mac it runs on, so remote ones stand out on bad wifi. */
	showsMacs: boolean;
	setShowsMacs: (showsMacs: boolean) => void;
	/** The sidebar lists only the sessions that wait on the user. */
	isClean: boolean;
	toggleClean: () => void;
	cleanLayout: CleanLayout;
	setCleanLayout: (cleanLayout: CleanLayout) => void;
	/** The stage folders the user closed in clean mode, in every project. */
	cleanFolded: readonly FolderStage[];
	toggleCleanFolder: (stage: FolderStage) => void;
}

/** The switches in Settings, Fleet, and clean mode's. Kept on this Mac. */
export const useFleetSettings = create<FleetSettingsState>()(
	persist(
		(set) => ({
			showsMacs: false,
			setShowsMacs: (showsMacs) => set({ showsMacs }),
			isClean: false,
			toggleClean: () => set((state) => ({ isClean: !state.isClean })),
			cleanLayout: "one",
			setCleanLayout: (cleanLayout) => set({ cleanLayout }),
			cleanFolded: [],
			toggleCleanFolder: (stage) =>
				set(({ cleanFolded }) => ({
					cleanFolded: cleanFolded.includes(stage)
						? cleanFolded.filter((folded) => folded !== stage)
						: [...cleanFolded, stage],
				})),
		}),
		{ name: FLEET_SETTINGS_KEY, version: 1 },
	),
);
