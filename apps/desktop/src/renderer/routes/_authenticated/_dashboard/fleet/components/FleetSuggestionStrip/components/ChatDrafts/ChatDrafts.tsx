import type { MouseEvent } from "react";
import { DriverLabel } from "renderer/routes/_authenticated/_dashboard/components/DriverLabel";
import { TAKE } from "../../../../utils/fleetAsks";
import { isKeyTaken } from "../../utils/isKeyTaken";
import { Draft } from "./components/Draft";

/**
 * The answers the user can send, at the end of the chat, each as the message it would
 * be: the recommendation first, then the others. Return sends the one with ↩,
 * and ↓ and ↑ move that. The one the user sent stays, fainter, until it is in the chat.
 * None is in the user's message, so a file the user adds or a word the user types never goes out with it.
 */
export function ChatDrafts({
	drafts,
	atReturn,
	isFocused,
	isSending,
	onPress,
}: {
	drafts: readonly { n: number; text: string; sends: boolean }[];
	/** Which of them Return sends. */
	atReturn: number;
	/** The keyboard is in the message box. */
	isFocused: boolean;
	isSending: boolean;
	onPress: (n: number, event: MouseEvent) => void;
}) {
	return (
		<div
			// Session recordings and click capture skip it.
			className="ph-no-capture flex flex-col items-end gap-2 px-4 pt-3 pb-1.5 pl-14"
			data-fleet-drafts={
				isSending ? "sending" : isFocused ? "focused" : "unfocused"
			}
		>
			{isSending ? (
				<DriverLabel />
			) : (
				<DriverLabel
					words={drafts.length > 1 ? "Driver suggestions" : "Driver suggestion"}
					className="-ml-10 mr-0 justify-center self-stretch"
				/>
			)}
			{drafts.map(({ n, text, sends }) => {
				const isAtReturn = n === atReturn;
				const hasKey = n !== TAKE && !isKeyTaken(n);
				return (
					<Draft
						key={n}
						n={n}
						text={text}
						keys={isAtReturn ? "↩" : hasKey ? `⌥${n}` : null}
						shortcut={isAtReturn ? "Enter" : hasKey ? `Alt+${n}` : undefined}
						note={sends ? null : "edit first"}
						isDim={!isFocused}
						isSending={isSending}
						onPress={(event) => onPress(n, event)}
					/>
				);
			})}
		</div>
	);
}
