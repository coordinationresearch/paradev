import type { ReactNode } from "react";
import { WaitingMessageBox } from "../../../WaitingMessageBox";
import { MessageQueueProvider } from "../../messageQueue";
import type { useMessageBox } from "../../useMessageBox";
import { type WaitingBox, WaitingBoxProvider } from "../../waitingBox";

/** The pane, over the box for a Mac that doesn't answer. A view in it with a box of its own takes that one's place. */
export function PaneMessageBox({
	hostName,
	box,
	queue,
	takeOver,
	hasOwnBox,
	sendAgain,
	takeBack,
	children,
}: Pick<
	ReturnType<typeof useMessageBox>,
	"box" | "queue" | "takeOver" | "hasOwnBox" | "sendAgain" | "takeBack"
> & {
	hostName: string | null;
	children: ReactNode;
}) {
	const waiting: WaitingBox | null = box?.message
		? {
				message: box.message,
				hostName,
				isLive: box.isLive,
				isKept: box.isKept,
				isOlderMac: box.isOlderMac,
				sendAgain,
				takeBack,
				discard: box.onDiscard,
			}
		: null;
	return (
		<MessageQueueProvider value={{ ...queue, hostName }}>
			<WaitingBoxProvider value={{ box: waiting, takeOver }}>
				{children}
				{box && !hasOwnBox && (
					<WaitingMessageBox hostName={hostName} {...box} />
				)}
			</WaitingBoxProvider>
		</MessageQueueProvider>
	);
}
