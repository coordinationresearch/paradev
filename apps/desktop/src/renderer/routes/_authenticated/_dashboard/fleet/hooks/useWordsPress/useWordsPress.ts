import type { FleetLaunchReply } from "main/lib/fleet-launch";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { useFleetActionsStore } from "../../utils/fleetActions";
import type { SendWordsResult } from "../../utils/fleetWords";
import { countsAsYes } from "../../utils/wordsOnScreen";

/** Undefined is a call that broke, and null a launcher that never took it. */
function sendResult(
	reply: FleetLaunchReply | null | undefined,
): SendWordsResult {
	if (reply === null) return "unreached";
	// Without a clear word back they may have gone.
	return reply?.op === "open-send" ? reply.result : "unsure";
}

/** When the user pressed, and where. */
export interface WordsPress {
	at: number;
	isCard?: boolean;
	/** For a Return: since when the user did nothing else in that box. */
	quietSince?: number;
}

/**
 * What the user can do with the words over the Open row or on a card. `send` is the
 * only thing in the app that sends them, and `countsAsYes` decides whether the user's
 * press does.
 */
export function useWordsPress(): {
	send: (key: string, press: WordsPress) => void;
	close: () => void;
} {
	const { mutateAsync } = electronTrpc.window.askFleetLaunch.useMutation();
	const send = async (key: string, press: WordsPress) => {
		const { words, startSend, endSend } = useFleetActionsStore.getState();
		if (words?.key !== key || !countsAsYes({ key, ...press })) return;
		if (!startSend(key)) return;
		const { hostId, workspaceId: workspace, id, sha256 } = words;
		const reply = await mutateAsync({
			op: "open-send",
			hostId,
			workspace,
			id,
			words: sha256,
		}).catch(() => undefined);
		endSend(key, sendResult(reply));
	};
	const close = () => {
		const { words, closeWords } = useFleetActionsStore.getState();
		if (!words) return;
		closeWords();
		const { hostId, workspaceId: workspace, id } = words;
		// The launcher forgets the words by itself soon, so a miss needs no word.
		mutateAsync({ op: "open-hide", hostId, workspace, id }).catch(() => {});
	};
	return {
		send: (key, press) => void send(key, press),
		close,
	};
}
