import type {
	ComposerMentionEntry,
	ComposerMentionProvider,
} from "@superset/chat-ui/PromptInput";
import type { ReactNode } from "react";

/**
 * Fleet: "@" in the new-session prompt picks the session's project instead of
 * mentioning files, pages, plugins or issues (the user, 2026-12-18). The list
 * keeps the project pill's order, and picking one removes the "@query" text
 * (the composer drops the typed token before it calls select).
 */
export const PROJECT_MENTION_TRIGGER = "@";
export const PROJECT_MENTION_PROVIDER_ID = "fleet-project-at";

interface MentionProject {
	id: string;
	name: string;
}

interface ProjectMentionOptions<P extends MentionProject> {
	/** In the pill's order. */
	projects: readonly P[];
	title: string;
	noProjectLabel: string;
	/** Null picks "No project". */
	onSelectProject: (projectId: string | null) => void;
	projectIcon: (project: P) => ReactNode;
	noProjectIcon: ReactNode;
}

export function projectMentionProvider<P extends MentionProject>({
	projects,
	title,
	noProjectLabel,
	onSelectProject,
	projectIcon,
	noProjectIcon,
}: ProjectMentionOptions<P>): ComposerMentionProvider {
	const entries: ComposerMentionEntry[] = [
		...projects.map((project) => ({
			id: `project:${project.id}`,
			label: project.name,
			icon: projectIcon(project),
			select: () => onSelectProject(project.id),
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
