import { useSendPress } from "../../../FleetOpenRow/hooks/useSendPress";
import { CardButton } from "../CardButton";

/** Sends the words with this key, for a press that began and ended on it. */
export function SendButton({
	wordsKey,
	hint,
	onSend,
	onReturnFocus,
}: {
	wordsKey: string;
	hint: string | undefined;
	onSend: (key: string, at: number) => void;
	onReturnFocus: () => void;
}) {
	const send = useSendPress(wordsKey, onSend);
	return (
		<CardButton
			data-fleet-send-words=""
			isMain
			hint={hint}
			onReturnFocus={onReturnFocus}
			{...send}
		>
			Yes, send
		</CardButton>
	);
}
