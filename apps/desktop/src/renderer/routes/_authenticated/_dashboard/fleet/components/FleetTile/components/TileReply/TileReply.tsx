import { Kbd } from "@superset/ui/kbd";
import type { KeyboardEvent } from "react";
import { useSendToTerminalAgent } from "renderer/hooks/host-service/useSendToTerminalAgent";
import { useTileRepliesStore } from "../../../../utils/tileReplies";

/** Why a reply can't go to the session's agent now. */
export type ReplyBlock = "asking" | "no-agent";

const BLOCKED: Record<ReplyBlock, string> = {
	asking: "It's waiting on a choice in the chat",
	"no-agent": "No agent in this session to reply to",
};

/** Answers the session's agent from under its page or website. */
export function TileReply({
	workspaceId,
	terminalId,
	about,
	block,
	onShowChat,
}: {
	workspaceId: string;
	terminalId: string | null;
	about: string;
	block: ReplyBlock | null;
	onShowChat: () => void;
}) {
	const { send } = useSendToTerminalAgent();
	const reply = useTileRepliesStore((state) =>
		terminalId ? state.replies[terminalId] : undefined,
	);
	const { write, submit: submitReply } = useTileRepliesStore.getState();
	const text = reply?.text ?? "";
	const isSending = reply?.status === "sending";
	const submit = async () => {
		if (!terminalId) return;
		await submitReply(terminalId, (text) =>
			send({ workspaceId, terminalId, text, submit: true }),
		);
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if (event.key !== "Enter" || event.shiftKey) return;
		if (event.nativeEvent.isComposing) return;
		event.preventDefault();
		void submit();
	};

	if (block) {
		return (
			<div className="flex h-9 shrink-0 items-center gap-2 border-border border-t px-2 text-[13px] text-muted-foreground">
				<span className="min-w-0 flex-1 truncate">{BLOCKED[block]}</span>
				<button
					type="button"
					data-fleet-reply
					onClick={onShowChat}
					className="shrink-0 rounded px-2 py-1 text-foreground hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
				>
					Show the chat
				</button>
			</div>
		);
	}
	return (
		<div className="flex shrink-0 items-end gap-2 border-border border-t px-2 py-1.5">
			<textarea
				data-fleet-reply
				rows={1}
				value={text}
				readOnly={isSending || !terminalId}
				onChange={(event) =>
					terminalId && write(terminalId, event.target.value)
				}
				onKeyDown={onKeyDown}
				aria-label={`Reply about ${about}`}
				placeholder={
					reply?.status === "sent"
						? "Sent. Reply again"
						: `Reply about ${about}`
				}
				className="ph-no-capture field-sizing-content max-h-28 min-w-0 flex-1 resize-none bg-transparent py-1 text-[13px] outline-none placeholder:text-muted-foreground"
			/>
			<button
				type="button"
				onClick={() => void submit()}
				disabled={isSending || !text.trim()}
				className="flex shrink-0 items-center gap-1.5 rounded px-2 py-1 text-[13px] hover:bg-accent disabled:text-muted-foreground disabled:hover:bg-transparent"
			>
				{isSending ? (
					"Sending…"
				) : (
					<>
						Send <Kbd className="h-4 min-w-4">↵</Kbd>
					</>
				)}
			</button>
		</div>
	);
}
