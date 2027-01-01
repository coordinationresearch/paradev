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

/** In the folders' order. */
export const CLEAN_STAGES: readonly CleanStage[] = [
	...FOLDER_ORDER.filter((stage) => stage !== "pinned"),
	"none",
];
/** Bound: the projects the user pressed a count in, and those the user closed, newest last. */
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
	/** The projects the user closed, which show only their header. */
	folded: readonly string[];
	/** Those from before every project showed everything, closed again after it. */
	foldedBefore: readonly string[];
	/** The stages the user opened with their counts on Priority's header. */
	priority: readonly CleanStage[];
}

export const DEFAULT_CLEAN_CHOICES: CleanChoices = {
	always: ["done"],
	stages: {},
	isWhole: false,
	exceptions: [],
	folded: [],
	foldedBefore: [],
	priority: [],
};

export const cleanStage = (stage: FolderStage | null): CleanStage =>
	stage === null || stage === "pinned" ? "none" : stage;

const isAlways = (always: readonly string[], stage: CleanStage): boolean =>
	(stage !== "none" && asksUser(stage)) || always.includes(stage);

/** Whether a stage shows in every project the user hasn't pressed its count in. */
export const isUsualStage = (
	{ always }: CleanChoices,
	stage: CleanStage,
): boolean => isAlways(always, stage);

/** Whether a project shows every session it has. */
export const isWholeProject = (
	{ isWhole, exceptions }: CleanChoices,
	projectId: string,
): boolean => isWhole !== exceptions.includes(projectId);

export const isFoldedProject = (
	{ folded }: CleanChoices,
	projectId: string,
): boolean => folded.includes(projectId);

/** Whether a stage shows in a project that doesn't show everything. */
export const isOwnStage = (
	{ always, stages }: CleanChoices,
	projectId: string,
	stage: CleanStage,
): boolean => stages[projectId]?.[stage] ?? isAlways(always, stage);

/** Whether a stage shows in a project while it's open. */
export const showsStage = (
	choices: CleanChoices,
	projectId: string,
	stage: CleanStage,
): boolean =>
	isWholeProject(choices, projectId) || isOwnStage(choices, projectId, stage);

/** Whether Queue and One list, which have no counts to press, list a stage. */
export const listsStage = (
	choices: CleanChoices,
	stage: FolderStage | null,
): boolean => choices.isWhole || isAlways(choices.always, cleanStage(stage));

/**
 * Whether Priority lists a stage whatever the user pressed there. In By project that
 * is only what waits on the user, and in One list what the list shows too.
 */
const isPriorityStage = (
	choices: CleanChoices,
	isList: boolean,
	stage: FolderStage | null,
): boolean =>
	(stage !== null && asksUser(stage)) || (isList && listsStage(choices, stage));

/** Whether Priority lists a stage. */
export const showsInPriority = (
	choices: CleanChoices,
	isList: boolean,
	stage: FolderStage | null,
): boolean =>
	isPriorityStage(choices, isList, stage) ||
	choices.priority.includes(cleanStage(stage));

/**
 * Which of Priority's counted stages show. One it always lists has no switch,
 * since those rows are listed nowhere else.
 */
export const prioritySwitches = (
	choices: CleanChoices,
	isList: boolean,
	counted: readonly { stage: FolderStage }[],
): ReadonlyMap<FolderStage, boolean> =>
	new Map(
		counted.flatMap(({ stage }) =>
			isPriorityStage(choices, isList, stage)
				? []
				: [[stage, showsInPriority(choices, isList, stage)] as const],
		),
	);

/** Shows or folds one stage in Priority. */
export const togglePriorityStage = (
	choices: CleanChoices,
	stage: CleanStage,
): CleanChoices => ({
	...choices,
	priority: choices.priority.includes(stage)
		? choices.priority.filter((shown) => shown !== stage)
		: [...choices.priority, stage],
});

const unfold = (choices: CleanChoices, projectId: string): CleanChoices => ({
	...choices,
	folded: choices.folded.filter((id) => id !== projectId),
});

/** Without the stages shown in a project that have no count to fold them by. */
function dropUncounted(choices: CleanChoices, projectId: string): CleanChoices {
	const pressed = choices.stages[projectId];
	if (!pressed?.none && !pressed?.later) return choices;
	const { [projectId]: _, ...others } = choices.stages;
	const kept = Object.entries(pressed).filter(
		([stage, shows]) => !(shows && (stage === "none" || stage === "later")),
	);
	return {
		...choices,
		stages:
			kept.length > 0
				? { ...others, [projectId]: Object.fromEntries(kept) }
				: others,
	};
}

/**
 * Closes a project, or opens it at its own stages. One with
 * no row at those (`hasOwnRows`) opens with everything, until the user closes it.
 */
export function pressProject(
	choices: CleanChoices,
	projectId: string,
	hasOwnRows: boolean,
): CleanChoices {
	const isWhole = isWholeProject(choices, projectId);
	if (isFoldedProject(choices, projectId)) {
		const opened = unfold(choices, projectId);
		return hasOwnRows || isWhole ? opened : flipWhole(opened, projectId);
	}
	if (!hasOwnRows && !isWhole) return flipWhole(choices, projectId);
	const own = dropUncounted(
		isWhole && !choices.isWhole ? flipWhole(choices, projectId) : choices,
		projectId,
	);
	return hasOwnRows || choices.isWhole
		? {
				...own,
				folded: [...own.folded.slice(1 - PROJECTS_CAP), projectId],
			}
		: own;
}

function flipWhole(choices: CleanChoices, projectId: string): CleanChoices {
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
	folded: choices.isWhole ? choices.foldedBefore : [],
	foldedBefore: choices.isWhole ? [] : choices.folded,
});

/**
 * Shows or folds one stage in one project. In a project that shows everything,
 * the rest of it stays. A closed project opens, with that stage shown.
 */
export function toggleStage(
	choices: CleanChoices,
	projectId: string,
	stage: CleanStage,
): CleanChoices {
	if (isFoldedProject(choices, projectId)) {
		const opened = unfold(choices, projectId);
		return showsStage(opened, projectId, stage)
			? opened
			: toggleStage(opened, projectId, stage);
	}
	const isShown = showsStage(choices, projectId, stage);
	const wasWhole = isWholeProject(choices, projectId);
	const pressed = Object.fromEntries(
		CLEAN_STAGES.flatMap((each) => {
			const shows =
				each === stage ? !isShown : showsStage(choices, projectId, each);
			return shows === isAlways(choices.always, each) ? [] : [[each, shows]];
		}),
	);
	const others = Object.entries(choices.stages).filter(
		([id]) => id !== projectId,
	);
	return {
		...(wasWhole ? flipWhole(choices, projectId) : choices),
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
	const { always, stages, priority } = choices;
	const wasShown = always.includes(stage);
	return {
		...choices,
		priority: wasShown ? priority.filter((shown) => shown !== stage) : priority,
		always: wasShown
			? always.filter((shown) => shown !== stage)
			: [...always, stage],
		stages: Object.fromEntries(
			Object.entries(stages).flatMap(([id, { [stage]: _, ...rest }]) =>
				Object.keys(rest).length > 0 ? [[id, rest]] : [],
			),
		),
	};
}
