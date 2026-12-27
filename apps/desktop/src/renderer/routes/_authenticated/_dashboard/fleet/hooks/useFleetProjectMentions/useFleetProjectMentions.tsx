import { useLingui } from "@lingui/react/macro";
import type { ComposerMentionProvider } from "@superset/chat-ui/PromptInput";
import { useMemo } from "react";
import { LuBox } from "react-icons/lu";
import { ProjectThumbnail } from "renderer/routes/_authenticated/components/ProjectThumbnail";
import {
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
): (providers: ComposerMentionProvider[]) => ComposerMentionProvider[] {
	const { t } = useLingui();
	return useMemo(
		() =>
			withProjectMention(
				projectMentionProvider({
					projects,
					title: t({ message: "Project" }),
					noProjectLabel: t({ message: "No project" }),
					onSelectProject,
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
