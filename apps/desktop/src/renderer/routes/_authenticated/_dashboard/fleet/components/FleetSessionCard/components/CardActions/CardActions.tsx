import { Button } from "@superset/ui/button";
import { cn } from "@superset/ui/utils";
import {
	type ReactNode,
	useEffect,
	useEffectEvent,
	useRef,
	useState,
} from "react";
import type { FleetSaid } from "shared/types/fleet-said";
import { UNDO_MS, useCardRepliesStore } from "../../../../utils/cardReplies";
import type { SessionCard } from "../../../../utils/sessionCard";
import { useCardSend } from "../../hooks/useCardSend";
import { CardKey } from "../CardKey";
import { CardReplyBox } from "./components/CardReplyBox";
import "./CardActions.css";

const CLOSE_MS = 900;
/** A second button on the card, whose ground is too near the theme's secondary fill to show it. */
export const QUIET_BUTTON =
	"h-7 shrink-0 gap-1.5 bg-foreground/10 px-2.5 text-xs hover:bg-foreground/15 dark:hover:bg-foreground/15";
const PLACEHOLDER: Partial<Record<SessionCard["stage"], string>> = {
	grill: "Or: 2 no, wait",
	quick: "Or answer",
};

/** The card's one-click answer and its reply box. */
export function CardActions({
	workspace,
	card,
	said,
	children,
	onHold,
	onSent,
}: {
	workspace: { id: string; hostId: string };
	card: SessionCard;
	said: FleetSaid;
	/** Buttons that send nothing, before the reply box. */
	children?: ReactNode;
	/** Keeps the card open while the user types. */
	onHold: (isHeld: boolean) => void;
	onSent: () => void;
}) {
	const { id } = workspace;
	const reply = useCardRepliesStore((state) => state.replies[id]);
	const { write, countDown, undo, submit } = useCardRepliesStore.getState();
	const send = useCardSend(workspace, said);
	const draft = reply?.draft ?? "";
	const isOldDraft = !!draft && reply?.draftAt !== said.at;
	// One on its way shows on any card: the session takes no other until it's there.
	const status =
		!reply || (reply.status === "sent" && reply.at !== said.at)
			? "idle"
			: reply.status;

	const [openedAt] = useState(Date.now);
	const startedAt = reply?.since ?? 0;

	const leave = useEffectEvent(onSent);
	const isSent = status === "sent";
	const wasSent = useRef(isSent);
	useEffect(() => {
		// Only the card the user answered from closes, not one the user opens after.
		if (!isSent) wasSent.current = false;
		if (!isSent || wasSent.current) return;
		const timer = setTimeout(leave, CLOSE_MS);
		return () => clearTimeout(timer);
	}, [isSent]);

	// Answered from the reply box, the card stays for its Undo wherever the pointer is.
	const [isKept, setIsKept] = useState(false);
	const isCounting = status === "counting";
	const hold = useEffectEvent(onHold);
	useEffect(() => {
		if (!isKept || !isCounting) return;
		hold(true);
		return () => {
			setIsKept(false);
			hold(false);
		};
	}, [isKept, isCounting]);

	if (status !== "idle") {
		return (
			<div
				data-fleet-card-status={status}
				className="flex h-7 items-center gap-1.5 text-xs"
			>
				<div className="relative flex h-full min-w-0 flex-1 items-center overflow-hidden rounded-md bg-foreground/[0.07] px-2.5">
					{status === "counting" && (
						<span
							aria-hidden="true"
							className="fleet-card-countdown absolute inset-0 origin-left bg-primary/20"
							style={{
								animationDuration: `${UNDO_MS}ms`,
								// On a card opened midway, the bar is where the time is.
								animationDelay: `${Math.min(0, startedAt - openedAt)}ms`,
							}}
						/>
					)}
					<span className="relative min-w-0 truncate">
						{status === "sent" ? "Sent" : "Sending"} “{reply?.sending}”
					</span>
				</div>
				{status === "counting" && (
					<Button
						variant="ghost"
						size="sm"
						data-card-key="undo"
						className={QUIET_BUTTON}
						onClick={() => undo(id)}
					>
						Undo
						<CardKey keys="⌘Z" />
					</Button>
				)}
			</div>
		);
	}
	const { quick } = card;
	return (
		<>
			{isOldDraft && card.canReply && (
				<p className="text-[11px] text-muted-foreground">
					You wrote this before its newest reply
				</p>
			)}
			<div className="flex items-end gap-1.5 empty:hidden">
				{quick && (
					<Button
						size="sm"
						variant={card.stage === "review" ? "ghost" : "default"}
						// With words in the box, ⌘Enter is for those.
						data-card-key={draft.trim() ? undefined : "yes"}
						className={cn(
							"h-7 gap-1.5 px-2.5 text-xs",
							card.stage === "review" && [QUIET_BUTTON, "order-1"],
						)}
						onClick={() => {
							setIsKept(
								!!document.activeElement?.matches("[data-fleet-card-reply]"),
							);
							countDown(id, said.at, quick.text, send);
						}}
					>
						{quick.label}
						<CardKey keys="⌘↵" className={cn(draft.trim() && "opacity-40!")} />
					</Button>
				)}
				{children}
				{card.canReply && (
					<CardReplyBox
						value={draft}
						placeholder={(quick && PLACEHOLDER[card.stage]) ?? "Reply"}
						onChange={(text) => write(id, said.at, text)}
						onSubmit={() => void submit(id, said.at, send)}
						onHold={onHold}
					/>
				)}
			</div>
		</>
	);
}
