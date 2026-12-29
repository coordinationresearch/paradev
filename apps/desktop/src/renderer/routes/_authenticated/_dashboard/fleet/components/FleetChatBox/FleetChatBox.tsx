import { cn } from "@superset/ui/utils";
import {
	type CSSProperties,
	type FocusEvent,
	type KeyboardEvent,
	type PointerEvent,
	type ReactNode,
	useEffect,
	useState,
} from "react";
import { useHeight } from "../../hooks/useHeight";

const REST_AFTER_MS = 3_000;
/** One line: the row with the agent's mark, a line of text and Send. */
const RESTING_HEIGHT = 40;

/** For the editor inside it, whose words the resting line takes over. */
export const FLEET_CHAT_EDITOR_CLASSNAME =
	"px-2 py-2.5 transition-opacity duration-150 group-data-resting/chat-box:opacity-0";

/** For the form inside it, which draws no box of its own. */
export const FLEET_CHAT_FORM_CLASSNAME =
	"[&>[data-slot=input-group]]:h-auto [&>[data-slot=input-group]]:flex-col [&>[data-slot=input-group]]:border-0 [&>[data-slot=input-group]]:bg-transparent! [&>[data-slot=input-group]]:shadow-none";

/** The message between the agent's mark and Send, which stay on its last line as it grows. */
export function FleetChatRow({
	mark,
	send,
	children,
}: {
	mark: ReactNode;
	send: ReactNode;
	children: ReactNode;
}) {
	return (
		<div className="flex w-full items-end">
			<span className="flex h-10 w-8 shrink-0 items-center pl-3">{mark}</span>
			<div className="min-w-0 flex-1">{children}</div>
			<span className="flex h-10 w-9 shrink-0 items-center justify-end pr-2">
				{send}
			</span>
		</div>
	);
}

export const FLEET_GLASS_CLASSNAME =
	"border-[0.5px] border-foreground/15 bg-popover/60 backdrop-blur-[14px] backdrop-saturate-150";

const MODIFIERS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock"]);

/** Whether a key is for the message, not a shortcut or a stop. */
function isTyping({ key, metaKey, ctrlKey }: KeyboardEvent): boolean {
	return !metaKey && !ctrlKey && key !== "Escape" && !MODIFIERS.has(key);
}

/**
 * The chat view's message box: glass over the chat, one line tall until the
 * message needs more, and again once the user stops typing. A
 * key, a click or new words open it again, and an answer drawn in it
 * (`ChatAnswer`) keeps it open.
 */
export function FleetChatBox({
	text,
	placeholder,
	staysOpen,
	onFocusInput,
	onOpenHeight,
	restAfterMs = REST_AFTER_MS,
	children,
}: {
	text: string;
	placeholder: string;
	/** It holds what one line can't show, such as files or an open menu. */
	staysOpen: boolean;
	onFocusInput: () => void;
	/** How tall it is when open, which is the room the chat leaves for it. */
	onOpenHeight?: (height: number) => void;
	restAfterMs?: number;
	children: ReactNode;
}) {
	const [contentRef, openHeight] = useHeight();
	/** When the user last did something here. Null while it rests. */
	const [usedAt, setUsedAt] = useState<number | null>(() => Date.now());
	const [seenText, setSeenText] = useState(text);
	if (text !== seenText) {
		setSeenText(text);
		setUsedAt(Date.now());
	}
	/** Words an input method hasn't given the draft yet, so the resting line can't show them. */
	const [isComposing, setIsComposing] = useState(false);
	const isHeldOpen = staysOpen || isComposing;
	const isResting = usedAt === null && !isHeldOpen;

	useEffect(() => {
		if (usedAt === null || isHeldOpen) return;
		const timer = setTimeout(() => setUsedAt(null), restAfterMs);
		return () => clearTimeout(timer);
	}, [usedAt, isHeldOpen, restAfterMs]);

	useEffect(() => {
		if (openHeight > 0) onOpenHeight?.(openHeight);
	}, [openHeight, onOpenHeight]);

	const use = () => setUsedAt(Date.now());
	const onPointerDown = (event: PointerEvent) => {
		use();
		if (!isResting || (event.target as Element).closest("button")) return;
		event.preventDefault();
		onFocusInput();
	};
	const onBlur = ({ currentTarget, relatedTarget }: FocusEvent) => {
		if (currentTarget.contains(relatedTarget)) return;
		setIsComposing(false);
		setUsedAt(null);
	};

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: it only watches the box inside it
		<div
			data-resting={isResting || undefined}
			className={cn(
				"group/chat-box relative max-h-(--chat-room) cursor-text overflow-clip rounded-[14px] transition-[height] duration-[180ms] ease-out motion-reduce:transition-none",
				openHeight > 0 && "has-[[data-fleet-prompt-answer]]:h-(--open-height)!",
			)}
			style={
				{
					height: isResting ? RESTING_HEIGHT : openHeight || undefined,
					"--open-height": `${openHeight}px`,
				} as CSSProperties
			}
			onFocus={use}
			onCompositionStart={() => setIsComposing(true)}
			onCompositionEnd={() => setIsComposing(false)}
			onBlur={onBlur}
			onKeyDownCapture={(event) => {
				if (isTyping(event)) use();
			}}
			onPointerDown={onPointerDown}
		>
			{/* A layer of its own: a blur on the box would move the "@" menu, which is placed by the window. */}
			<div
				className={cn(
					"pointer-events-none absolute inset-0 rounded-[inherit]",
					FLEET_GLASS_CLASSNAME,
				)}
			/>
			<div
				data-chat-box-room=""
				className={cn(
					"max-h-(--chat-room) overflow-y-auto",
					openHeight > 0 ? "absolute inset-x-0 bottom-0" : "relative",
				)}
			>
				<div ref={contentRef}>{children}</div>
			</div>
			<div
				aria-hidden="true"
				className={cn(
					"pointer-events-none absolute inset-x-0 bottom-0 flex h-10 items-center pr-11 pl-10 text-sm transition-opacity duration-150 group-has-[[data-fleet-prompt-answer]]/chat-box:opacity-0!",
					isResting ? "opacity-100" : "opacity-0",
				)}
			>
				<span className={cn("truncate", !text && "text-muted-foreground")}>
					{text || placeholder}
				</span>
			</div>
		</div>
	);
}
