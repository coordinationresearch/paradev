import { cn } from "@superset/ui/utils";
import type { KeyboardEvent, Ref } from "react";
import type { NotSent, WaitingMessage } from "shared/types/waiting-messages";
import { FleetKeys } from "../FleetKeys";

const NOT_SENT: Record<NotSent, string> = {
	"moved-on": "Not sent: the session went on after the copy you read",
	unread: "Not sent: the copy you read may miss its last reply",
	asking: "Not sent: it's waiting on a choice",
	closed: "Not sent: the agent you wrote to has closed",
	"in-doubt": "May not have arrived. Check the chat before you send it again",
	refused: "Not sent",
};

const BUTTON =
	"flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 font-medium text-foreground hover:bg-foreground/20 disabled:opacity-50 disabled:hover:bg-foreground/10";

/** Takes a message for an agent whose Mac doesn't answer, and says what becomes of it. */
export function WaitingMessageBox({
	message,
	hostName,
	isLive,
	isKept,
	isOlderMac,
	inputRef,
	onWrite,
	onSubmit,
	onDiscard,
}: {
	message: Pick<
		WaitingMessage,
		"text" | "status" | "read" | "why" | "detail"
	> | null;
	hostName: string | null;
	/** The pane shows the live session, so it goes at once. */
	isLive: boolean;
	/** It's on this Mac's disk, so a restart keeps it. */
	isKept: boolean;
	/** Its Mac answers, but takes no waiting messages until its app updates. */
	isOlderMac: boolean;
	inputRef?: Ref<HTMLTextAreaElement>;
	onWrite: (text: string) => void;
	onSubmit: () => void;
	onDiscard: () => void;
}) {
	const { text = "", status = "writing" } = message ?? {};
	const mac = hostName ?? "its Mac";
	const isQueued = status === "waiting" || status === "sending";
	// Going out, it lies over the terminal's last rows. The terminal has its full
	// height back before the agent answers, since growing under an agent that is
	// drawing leaves its lines doubled for a moment.
	const isLeaving =
		status === "sending" || (status === "waiting" && isLive && !isOlderMac);
	const onKeyDown = (event: KeyboardEvent) => {
		if (event.key !== "Enter" || event.shiftKey) return;
		if (event.nativeEvent.isComposing) return;
		event.preventDefault();
		if (!isQueued) onSubmit();
	};
	const note =
		status === "held" && message?.why
			? [NOT_SENT[message.why], message.detail].filter(Boolean).join(": ")
			: status === "sending"
				? "Sending…"
				: status === "waiting" && isLive
					? isOlderMac
						? `Sends once ${mac} updates Paradev`
						: "About to send"
					: !isKept && message
						? "This Mac couldn't save it, so quitting loses it"
						: status === "waiting"
							? message?.read === null
								? `Won't send by itself: this copy may miss its last reply. Send it when ${mac} is back`
								: `Sends when ${mac} is back`
							: null;

	return (
		<div
			data-waiting-message={status}
			className={cn(
				"flex shrink-0 flex-col gap-1 border-border border-t bg-[var(--fleet-cover-ground)] p-2 text-[13px] [anchor-name:--fleet-message-box]",
				isLeaving && "absolute inset-x-0 bottom-0 z-10",
			)}
		>
			<textarea
				ref={inputRef}
				rows={1}
				value={text}
				readOnly={status === "sending"}
				onChange={(event) => onWrite(event.target.value)}
				onKeyDown={onKeyDown}
				aria-label="Message for the agent"
				placeholder={`Write now, and it sends when ${mac} is back`}
				className={cn(
					"ph-no-capture field-sizing-content max-h-28 w-full resize-none rounded-lg border px-2.5 py-1.5 outline-none placeholder:text-muted-foreground",
					status === "writing" && "border-border bg-transparent",
					isQueued && "border-transparent bg-accent",
					status === "held" && "border-amber-500/60 bg-accent",
				)}
			/>
			{/* As tall with its buttons as without, so the session above never moves. */}
			<div className="flex min-h-7 items-center gap-1 pl-2.5 text-muted-foreground text-xs">
				<output
					className={cn(
						"min-w-0 flex-1",
						status === "held" && "text-amber-700 dark:text-amber-400",
					)}
				>
					{note}
				</output>
				{note && status !== "sending" && (
					<button type="button" onClick={onDiscard} className={BUTTON}>
						Discard
					</button>
				)}
				{!isQueued && (
					<button
						type="button"
						onClick={onSubmit}
						disabled={!text.trim()}
						className={cn(BUTTON, "bg-foreground/10")}
					>
						{isLive ? "Send" : "Send when back"}
						<FleetKeys keys="↩" />
					</button>
				)}
			</div>
		</div>
	);
}
