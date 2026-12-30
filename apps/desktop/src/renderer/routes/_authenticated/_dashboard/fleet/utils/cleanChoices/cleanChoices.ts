import { FOLDER_ORDER, type FolderStage } from "../orderSidebar";
import { asksUser } from "../queue";

/** A session's stage in clean mode; `none` is one with no stage. */
export type CleanStage = Exclude<FolderStage, "pinned"> | "none";

/** The stages View's Always show has. The ones that wait on the user always show. */
export const ALWAYS_STAGES = [
	"done",
	"peek",
	"running",
	"scheduled",
	"later",
] as const;
export type AlwaysStage = (typeof ALWAYS_STAGES)[number];

const ALL_STAGES: readonly CleanStage[] = [
	...FOLDER_ORDER.filter((stage) => stage !== "pinned"),
	"none",
];
/** Bound: the projects the user pressed a count in, newest last. */
const PROJECTS_CAP = 100;

/** Which stages' rows show in which project. */
export interface CleanChoices {
	/** Shown in every project the user hasn't pressed that count in. */
	always: readonly AlwaysStage[];
	/** The counts the user pressed, by project. */
	stages: Readonly<
		Record<string, Readonly<Partial<Record<CleanStage, boolean>>>>
	>;
	/** Whether every project shows everything, except those in `exceptions`, which are the other way. */
	isWhole: boolean;
	exceptions: readonly string[];
}

export const DEFAULT_CLEAN_CHOICES: CleanChoices = {
	always: ["done"],
	stages: {},
	isWhole: false,
	exceptions: [],
};

export const cleanStage = (stage: FolderStage | null): CleanStage =>
	stage === null || stage === "pinned" ? "none" : stage;

const isAlways = (always: readonly string[], stage: CleanStage): boolean =>
	(stage !== "none" && asksUser(stage)) || always.includes(stage);

/** Whether a project shows every session it has. */
export const isWholeProject = (
	{ isWhole, exceptions }: CleanChoices,
	projectId: string,
): boolean => isWhole !== exceptions.includes(projectId);

export const showsStage = (
	choices: CleanChoices,
	projectId: string,
	stage: CleanStage,
): boolean =>
	isWholeProject(choices, projectId) ||
	(choices.stages[projectId]?.[stage] ?? isAlways(choices.always, stage));

/** Whether One list, which has no counts to press, lists a stage. */
export const listsStage = (
	choices: CleanChoices,
	stage: FolderStage | null,
): boolean => choices.isWhole || isAlways(choices.always, cleanStage(stage));

/** Everything in one project, or back to the stages it showed before. */
export function toggleProject(
	choices: CleanChoices,
	projectId: string,
): CleanChoices {
	const { exceptions } = choices;
	return {
		...choices,
		exceptions: exceptions.includes(projectId)
			? exceptions.filter((id) => id !== projectId)
			: [...exceptions, projectId],
	};
}

/** Everything in every project, or each one's own stages again. */
export const toggleWhole = (choices: CleanChoices): CleanChoices => ({
	...choices,
	isWhole: !choices.isWhole,
	exceptions: [],
});

/** Shows or folds one stage in one project. In a project that shows everything, the rest of it stays. */
export function toggleStage(
	choices: CleanChoices,
	projectId: string,
	stage: CleanStage,
): CleanChoices {
	const isShown = showsStage(choices, projectId, stage);
	const wasWhole = isWholeProject(choices, projectId);
	const pressed = Object.fromEntries(
		ALL_STAGES.flatMap((each) => {
			const shows =
				each === stage ? !isShown : showsStage(choices, projectId, each);
			return shows === isAlways(choices.always, each) ? [] : [[each, shows]];
		}),
	);
	const others = Object.entries(choices.stages).filter(
		([id]) => id !== projectId,
	);
	return {
		...(wasWhole ? toggleProject(choices, projectId) : choices),
		stages: Object.fromEntries(
			Object.keys(pressed).length > 0
				? [...others.slice(1 - PROJECTS_CAP), [projectId, pressed]]
				: others,
		),
	};
}

/** Shows or folds one stage in every project at once, whatever the user pressed in each. */
export function toggleAlways(
	choices: CleanChoices,
	stage: AlwaysStage,
): CleanChoices {
	const { always, stages } = choices;
	return {
		...choices,
		always: always.includes(stage)
			? always.filter((shown) => shown !== stage)
			: [...always, stage],
		stages: Object.fromEntries(
			Object.entries(stages).flatMap(([id, { [stage]: _, ...rest }]) =>
				Object.keys(rest).length > 0 ? [[id, rest]] : [],
			),
		),
	};
}
