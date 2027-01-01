import { type ReactNode, useCallback } from "react";
import { useWorkspaceHostUrl } from "renderer/hooks/host-service/useWorkspaceHostUrl";
import {
	type ReadStepPicture,
	StepPicturesProvider,
} from "../../../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/providers/StepPicturesProvider";
import { readStepPicture } from "../../../../../../utils/readStepPicture";

/** The pictures this terminal's agent looked at, from its session's file. */
export function SessionPicturesProvider({
	workspaceId,
	terminalId,
	file,
	children,
}: {
	workspaceId: string;
	terminalId: string;
	/** Undefined until the agent has one. */
	file: string | undefined;
	children: ReactNode;
}) {
	const hostUrl = useWorkspaceHostUrl(workspaceId);
	const read = useCallback<ReadStepPicture>(
		async ({ at, index }) => {
			if (!hostUrl || !file) throw new Error("No Mac to read it from");
			return readStepPicture(
				{ hostUrl, workspaceId, terminalId },
				{ file, at, index },
			);
		},
		[hostUrl, workspaceId, terminalId, file],
	);
	return (
		<StepPicturesProvider chatId={`${terminalId}:${file}`} read={read}>
			{children}
		</StepPicturesProvider>
	);
}
