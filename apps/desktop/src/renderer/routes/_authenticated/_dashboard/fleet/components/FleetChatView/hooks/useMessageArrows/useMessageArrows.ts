import { type KeyboardEvent, useCallback, useRef } from "react";
import type { TranscriptHandle } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript";
import { addToDraft } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/TerminalPane/components/TerminalRichInput";
import { entersMessages } from "./utils/entersMessages";

/** Takes the keyboard from the message box to the messages above it, and back. */
export function useMessageArrows(terminalId: string, focusBox: () => void) {
	const transcriptRef = useRef<TranscriptHandle | null>(null);
	const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
		if (!entersMessages(event)) return;
		if (transcriptRef.current?.enterMessages({ byOwn: event.shiftKey }))
			event.preventDefault();
	};
	const leaveMessages = useCallback(
		(words?: string) => {
			if (words) addToDraft(terminalId, words);
			focusBox();
		},
		[terminalId, focusBox],
	);
	return { transcriptRef, onKeyDown, leaveMessages };
}
