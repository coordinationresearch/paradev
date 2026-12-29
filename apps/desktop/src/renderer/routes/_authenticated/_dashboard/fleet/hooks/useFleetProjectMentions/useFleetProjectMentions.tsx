import { useLingui } from "@lingui/react/macro";
import type {
	ComposerDraftSegment,
	ComposerMentionProvider,
} from "@superset/chat-ui/PromptInput";
import { useMemo, useRef } from "react";
import { LuBox } from "react-icons/lu";
import { ProjectThumbnail } from "renderer/routes/_authenticated/components/ProjectThumbnail";
import {
	namesProject,
	projectMentionProvider,
	withProjectMention,
} from "../../utils/projectMention";

interface MentionProject {
	id: string;
	name: string;
	iconUrl: string | null;
}

/**
 * Fleet: the new-session prompt's "@" list of projects, as a transform the
 * composer applies to its mention providers.
 */
export function useFleetProjectMentions(
	projects: readonly MentionProject[],
	onSelectProject: (projectId: string | null) => void,
	prompt: readonly ComposerDraftSegment[],
): (providers: ComposerMentionProvider[]) => ComposerMentionProvider[] {
	const { t } = useLingui();
	const latestPrompt = useRef(prompt);
	latestPrompt.current = prompt;
	return useMemo(
		() =>
			withProjectMention(
				projectMentionProvider({
					projects,
					title: t({ message: "Project" }),
					noProjectLabel: t({ message: "No project" }),
					onSelectProject,
					isNamed: () => namesProject(latestPrompt.current),
					projectIcon: (project) => (
						<ProjectThumbnail
							projectName={project.name}
							iconUrl={project.iconUrl}
							className="size-5"
						/>
					),
					noProjectIcon: <LuBox className="size-4" />,
				}),
			),
		[projects, onSelectProject, t],
	);
}
