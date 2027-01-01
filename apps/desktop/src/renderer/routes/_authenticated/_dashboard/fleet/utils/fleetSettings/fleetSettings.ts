import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
	type AlwaysStage,
	type CleanChoices,
	type CleanStage,
	DEFAULT_CLEAN_CHOICES,
	pressProject,
	toggleAlways,
	togglePriorityStage,
	toggleStage,
	toggleWhole,
} from "../cleanChoices";
import type { RowHeight } from "../rowHeights";
import type { Translucency } from "../translucency";

/** The localStorage key: what the user chose in Settings, Fleet, in the View popover and on the projects' counts. Bound: one object of switches, with the last 100 projects the user pressed a count in. */
export const FLEET_SETTINGS_KEY = "fleet-settings-v1";

/** What clean mode lists under Priority: every project, or one list with no projects. */
export type CleanLayout = "projects" | "list";

/** What the sidebar lists: everything, or one of clean mode's layouts. */
export type SidebarView = "all" | CleanLayout;

/** The sections the user can show or hide between Priority and the projects. */
export const SIDEBAR_SECTIONS = ["recent", "queue"] as const;
export type SidebarSection = (typeof SIDEBAR_SECTIONS)[number];

interface FleetSettings {
	/** Each session row ends in the Mac it runs on, so remote ones stand out on bad wifi. */
	showsMacs: boolean;
	/** The headers scrolled out of view stay drawn at the sidebar's top and bottom edges. Off unless the user turns it on. */
	sticksHeaders: boolean;
	/** How tall the sidebar's rows are. */
	rowHeight: RowHeight;
	/** How much of the desktop shows through. */
	translucency: Translucency;
	/** The sidebar lists the sessions that wait on the user, and the stages the user opened. */
	isClean: boolean;
	cleanLayout: CleanLayout;
	cleanChoices: CleanChoices;
	/** The sections each view shows. One list always has Queue: it is that list. */
	sections: Readonly<Record<SidebarView, readonly SidebarSection[]>>;
}

interface FleetSettingsState extends FleetSettings {
	setShowsMacs: (showsMacs: boolean) => void;
	setSticksHeaders: (sticksHeaders: boolean) => void;
	setRowHeight: (rowHeight: RowHeight) => void;
	setTranslucency: (translucency: Translucency) => void;
	toggleClean: () => void;
	/** Everything, or clean mode in one of its layouts. */
	pickView: (view: SidebarView) => void;
	/** Shows or hides a section in the view the user's in. */
	toggleSection: (section: SidebarSection) => void;
	toggleCleanAlways: (stage: AlwaysStage) => void;
	toggleCleanStage: (projectId: string, stage: CleanStage) => void;
	toggleCleanPriority: (stage: CleanStage) => void;
	/** Closes or opens a project. `hasOwnRows`: whether it has a row at its own stages. */
	pressCleanProject: (projectId: string, hasOwnRows: boolean) => void;
	toggleCleanWhole: () => void;
}

/** By project is the default. */
export const DEFAULT_FLEET_SETTINGS: FleetSettings = {
	showsMacs: false,
	sticksHeaders: false,
	rowHeight: "compact",
	// Max is the default.
	translucency: "max",
	isClean: true,
	cleanLayout: "projects",
	cleanChoices: DEFAULT_CLEAN_CHOICES,
	// By project starts with Queue.
	sections: {
		projects: ["queue"],
		list: ["queue"],
		all: ["recent", "queue"],
	},
};

export const sidebarView = ({
	isClean,
	cleanLayout,
}: Pick<FleetSettings, "isClean" | "cleanLayout">): SidebarView =>
	isClean ? cleanLayout : "all";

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

/** What the user kept over the defaults, so choices kept before a field existed have its default. */
export function mergeFleetSettings<T extends FleetSettings>(
	stored: unknown,
	current: T,
): T {
	const kept = (stored ?? {}) as Partial<FleetSettings>;
	return {
		...current,
		...kept,
		cleanChoices: { ...current.cleanChoices, ...kept.cleanChoices },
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
				setRowHeight: (rowHeight) => set({ rowHeight }),
				setTranslucency: (translucency) => set({ translucency }),
				toggleClean: () => set((state) => ({ isClean: !state.isClean })),
				pickView: (view) =>
					set(
						view === "all"
							? { isClean: false }
							: { isClean: true, cleanLayout: view },
					),
				toggleSection: (section) =>
					set((state) => {
						const view = sidebarView(state);
						const shown = state.sections[view];
						if (view === "list" && section === "queue") return state;
						return {
							sections: {
								...state.sections,
								[view]: shown.includes(section)
									? shown.filter((each) => each !== section)
									: [...shown, section],
							},
						};
					}),
				toggleCleanAlways: (stage) =>
					choose((choices) => toggleAlways(choices, stage)),
				toggleCleanStage: (projectId, stage) =>
					choose((choices) => toggleStage(choices, projectId, stage)),
				toggleCleanPriority: (stage) =>
					choose((choices) => togglePriorityStage(choices, stage)),
				pressCleanProject: (projectId, hasOwnRows) =>
					choose((choices) => pressProject(choices, projectId, hasOwnRows)),
				toggleCleanWhole: () => choose(toggleWhole),
			};
		},
		{
			name: FLEET_SETTINGS_KEY,
			version: 2,
			migrate: migrateFleetSettings,
			merge: mergeFleetSettings,
		},
	),
);
