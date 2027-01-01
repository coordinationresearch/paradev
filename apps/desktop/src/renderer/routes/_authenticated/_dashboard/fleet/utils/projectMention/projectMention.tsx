import {
	type ComposerActionContext,
	type ComposerChip,
	type ComposerDraftSegment,
	type ComposerMentionEntry,
	type ComposerMentionProvider,
	draftChips,
	draftText,
} from "@superset/chat-ui/PromptInput";
import type { ReactNode } from "react";

/**
 * Fleet: "@" in the new-session prompt picks the session's project instead of
 * mentioning files, pages, plugins or issues (the user, 2026-12-18). The list
 * keeps the project pill's order. The project's name stays in the prompt as a
 * chip, since it's a word of the user's sentence too (the user, 2026-12-28), and goes to
 * the session as "@Name". The first one picks and a later one is only a word, as
 * in Fleet's launcher and phone app.
 */
export const PROJECT_MENTION_TRIGGER = "@";
export const PROJECT_MENTION_PROVIDER_ID = "fleet-project-at";

interface MentionProject {
	id: string;
	name: string;
	iconUrl?: string | null;
}

const CHIP_KIND = "fleet_project";

function projectChip(project: MentionProject): ComposerChip {
	const name = `@${project.name}`;
	return {
		label: name,
		serialized: name,
		iconUrl: project.iconUrl ?? undefined,
		data: { kind: CHIP_KIND },
	};
}

function projectChips(prompt: readonly ComposerDraftSegment[]) {
	return draftChips(prompt).filter(
		(chip) => (chip.data as { kind?: string } | undefined)?.kind === CHIP_KIND,
	);
}

/** Whether a project named with "@" is still in the prompt. */
export function namesProject(prompt: readonly ComposerDraftSegment[]): boolean {
	return projectChips(prompt).length > 0;
}

/**
 * The prompt a session gets. A project's name alone isn't one: "@Core" and
 * Return still opens an empty session there.
 */
export function promptText(prompt: readonly ComposerDraftSegment[]): string {
	const text = draftText(prompt);
	const names = projectChips(prompt).map((chip) => chip.serialized);
	if (names.length === 0) return text;
	const rest = names.reduce((left, name) => left.replace(name, ""), text);
	return rest.trim() === "" ? "" : text;
}

interface ProjectMentionOptions<P extends MentionProject> {
	/** In the pill's order. */
	projects: readonly P[];
	title: string;
	noProjectLabel: string;
	/** Null picks "No project". */
	onSelectProject: (projectId: string | null) => void;
	/** Read as one is picked: the prompt names a project already. */
	isNamed: () => boolean;
	projectIcon: (project: P) => ReactNode;
	noProjectIcon: ReactNode;
}

export function projectMentionProvider<P extends MentionProject>({
	projects,
	title,
	noProjectLabel,
	onSelectProject,
	isNamed,
	projectIcon,
	noProjectIcon,
}: ProjectMentionOptions<P>): ComposerMentionProvider {
	const entries: ComposerMentionEntry[] = [
		...projects.map((project) => ({
			id: `project:${project.id}`,
			label: project.name,
			icon: projectIcon(project),
			select: (composer: ComposerActionContext) => {
				if (!isNamed()) onSelectProject(project.id);
				composer.insertChip(projectChip(project));
			},
		})),
		{
			id: "project:none",
			label: noProjectLabel,
			icon: noProjectIcon,
			select: () => onSelectProject(null),
		},
	];
	return {
		id: PROJECT_MENTION_PROVIDER_ID,
		title,
		priority: 0,
		trigger: PROJECT_MENTION_TRIGGER,
		solo: true,
		source: { kind: "static", load: () => entries },
	};
}

/** Every provider on "@" (an unset trigger means "@") gives way to the project picker. */
export function withProjectMention(
	project: ComposerMentionProvider,
): (providers: ComposerMentionProvider[]) => ComposerMentionProvider[] {
	return (providers) => [
		...providers.filter(
			(provider) =>
				(provider.trigger ?? PROJECT_MENTION_TRIGGER) !==
				PROJECT_MENTION_TRIGGER,
		),
		project,
	];
}
