import { usePromptInputController } from "@superset/ui/ai-elements/prompt-input";
import { useEffect } from "react";
import { draftOf } from "../../terminalDrafts";
import type { EarlyUploads, UploadHost } from "../../utils/earlyUploads";

/** Fleet: uploads what is in the terminal's message box, from when its host can take files. */
export function useEarlyUploads(
	terminalId: string,
	host: UploadHost,
	isReady: boolean,
): EarlyUploads {
	const { files } = usePromptInputController().attachments;
	const { uploads } = draftOf(terminalId);
	useEffect(() => {
		if (isReady) uploads.sync(files, host);
	}, [uploads, files, host, isReady]);
	return uploads;
}
