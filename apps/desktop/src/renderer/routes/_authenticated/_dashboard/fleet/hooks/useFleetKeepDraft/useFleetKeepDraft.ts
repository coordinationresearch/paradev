import type { ComposerDraft } from "@superset/chat-ui/PromptInput";
import { useCallback } from "react";
import {
	type NewWorkspaceDraft,
	useNewWorkspaceDraftStore,
} from "renderer/stores/new-workspace-draft";

/**
 * Saves what the composer holds, unless the draft was reset after that composer mounted.
 * A composer reports its text once more as it unmounts. On the page an empty one mounts next
 * and overwrites that; in the overlay nothing does, and the sent prompt came back.
 */
export function useFleetKeepDraft(
	resetKey: number,
	updateDraft: (patch: Partial<NewWorkspaceDraft>) => void,
) {
	return useCallback(
		({ segments, attachments }: ComposerDraft) => {
			if (useNewWorkspaceDraftStore.getState().resetKey !== resetKey) return;
			updateDraft({ promptDraft: segments, promptAttachments: attachments });
		},
		[resetKey, updateDraft],
	);
}
