import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
	type AlwaysStage,
	type CleanChoices,
	type CleanStage,
	DEFAULT_CLEAN_CHOICES,
	toggleAlways,
	toggleProject,
	toggleStage,
	toggleWhole,
} from "../cleanChoices";

/** The localStorage key: what the user chose in Settings, Fleet, in the View popover and on the projects' counts. Bound: one object of switches, with the last 100 projects the user pressed a count in. */
export const FLEET_SETTINGS_KEY = "fleet-settings-v1";

/** What clean mode lists under Priority: every project, or one list with no projects. */
export type CleanLayout = "projects" | "list";

interface FleetSettings {
	/** Each session row ends in the Mac it runs on, so remote ones stand out on bad wifi. */
	showsMacs: boolean;
	/** The headers scrolled out of view stay drawn at the sidebar's top and bottom edges. Off unless the user turns it on. */
	sticksHeaders: boolean;
	/** The sidebar lists the sessions that wait on the user, and the stages the user opened. */
	isClean: boolean;
	cleanLayout: CleanLayout;
	cleanChoices: CleanChoices;
}

interface FleetSettingsState extends FleetSettings {
	setShowsMacs: (showsMacs: boolean) => void;
	setSticksHeaders: (sticksHeaders: boolean) => void;
	toggleClean: () => void;
	/** Everything, or clean mode in one of its layouts. */
	pickView: (view: "all" | CleanLayout) => void;
	toggleCleanAlways: (stage: AlwaysStage) => void;
	toggleCleanStage: (projectId: string, stage: CleanStage) => void;
	toggleCleanProject: (projectId: string) => void;
	toggleCleanWhole: () => void;
}

/** By project is the default. */
export const DEFAULT_FLEET_SETTINGS: FleetSettings = {
	showsMacs: false,
	sticksHeaders: false,
	isClean: true,
	cleanLayout: "projects",
	cleanChoices: DEFAULT_CLEAN_CHOICES,
};

/** Version 1 started in All and had a view of one project. Both become By project, once; One list stays. */
export function migrateFleetSettings(stored: unknown): FleetSettings {
	const { showsMacs, sticksHeaders, isClean, cleanLayout } = (stored ?? {}) as {
		showsMacs?: boolean;
		sticksHeaders?: boolean;
		isClean?: boolean;
		cleanLayout?: string;
	};
	return {
		...DEFAULT_FLEET_SETTINGS,
		showsMacs: showsMacs === true,
		sticksHeaders: sticksHeaders === true,
		cleanLayout: isClean && cleanLayout === "list" ? "list" : "projects",
	};
}

/** The switches in Settings, Fleet, and clean mode's. Kept on this Mac. */
export const useFleetSettings = create<FleetSettingsState>()(
	persist(
		(set) => {
			const choose = (change: (choices: CleanChoices) => CleanChoices) =>
				set(({ cleanChoices }) => ({ cleanChoices: change(cleanChoices) }));
			return {
				...DEFAULT_FLEET_SETTINGS,
				setShowsMacs: (showsMacs) => set({ showsMacs }),
				setSticksHeaders: (sticksHeaders) => set({ sticksHeaders }),
				toggleClean: () => set((state) => ({ isClean: !state.isClean })),
				pickView: (view) =>
					set(
						view === "all"
							? { isClean: false }
							: { isClean: true, cleanLayout: view },
					),
				toggleCleanAlways: (stage) =>
					choose((choices) => toggleAlways(choices, stage)),
				toggleCleanStage: (projectId, stage) =>
					choose((choices) => toggleStage(choices, projectId, stage)),
				toggleCleanProject: (projectId) =>
					choose((choices) => toggleProject(choices, projectId)),
				toggleCleanWhole: () => choose(toggleWhole),
			};
		},
		{ name: FLEET_SETTINGS_KEY, version: 2, migrate: migrateFleetSettings },
	),
);
