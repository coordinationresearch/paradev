import { cn } from "@superset/ui/utils";
import {
	type CSSProperties,
	type KeyboardEvent,
	type PointerEvent,
	type ReactNode,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { useHeight } from "../../hooks/useHeight";
import { SPRINGS } from "../../utils/spring";
import { useLiquid } from "./hooks/useLiquid";

/** One line: the row with the agent's mark, a line of text and Send. */
export const RESTING_HEIGHT = 36;

/** For the editor inside it, whose words the resting line takes over. */
export const FLEET_CHAT_EDITOR_CLASSNAME =
	"min-h-[30px] max-h-[min(max(90px,var(--chat-room)*.6),calc(var(--chat-room)-6px))] px-2 py-[5px] transition-opacity duration-150 group-data-resting/chat-box:opacity-0";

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
		<div className="flex w-full items-end p-[3px]">
			<span className="flex size-[30px] shrink-0 items-center justify-center">
				{mark}
			</span>
			<div className="min-w-0 flex-1">{children}</div>
			{send}
		</div>
	);
}

/** The app's Reply box, clearer, as plain text shows less than the app's bubbles. The first brightness clips what is bright, so a white picture under it stays gray. */
export const FLEET_GLASS_CLASSNAME =
	"border-[0.5px] border-foreground/10 bg-white/60 dark:bg-[color-mix(in_srgb,color-mix(in_srgb,var(--color-foreground)_17%,var(--color-background))_50%,transparent)] backdrop-blur-[5px] backdrop-saturate-140 backdrop-brightness-150 backdrop-contrast-60 dark:[backdrop-filter:blur(5px)_saturate(1.4)_brightness(2.5)_brightness(.44)] [@media(prefers-reduced-transparency:reduce)]:bg-popover! [@media(prefers-reduced-transparency:reduce)]:backdrop-filter-none!";

/** The app's ring for a box whose message goes to an agent. */
const RING_CLASSNAME =
	"transition-shadow duration-200 group-focus-within/chat-box:shadow-[0_0_0_1px_color-mix(in_srgb,var(--chat-agent)_55%,transparent),0_0_6px_1px_color-mix(in_srgb,var(--chat-agent)_30%,transparent),0_0_16px_3px_color-mix(in_srgb,var(--chat-agent)_12%,transparent)]";

/** The light under the pointer, over the glass and under the user's words. */
const LIGHT_CLASSNAME =
	"opacity-0 transition-opacity duration-200 [background:radial-gradient(circle_280px_at_var(--liquid-x,50%)_var(--liquid-y,50%),rgb(255_255_255/.16),transparent),rgb(255_255_255/.096)] group-hover/chat-box:opacity-[.13] group-data-held/chat-box:opacity-50";

/** The button that goes to the chat's end, where the box is open. */
const TO_END = 'button[data-direction="end"]';

const CHAT = '[data-theme-surface="chat"]';

const MODIFIERS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock"]);

/** Whether a key is for the message, not a shortcut or a stop. */
function isTyping({ key, metaKey, ctrlKey }: KeyboardEvent): boolean {
	return !metaKey && !ctrlKey && key !== "Escape" && !MODIFIERS.has(key);
}

/**
 * The chat view's message box, built as the app's Reply box is: glass over the
 * chat, as tall as its words. It takes a new line at once as the user types and
 * eases down when it empties. A long message is one line only after a click
 * outside the box while the user reads back in the chat. A key, a click, new words or
 * the chat's end opens it.
 */
export function FleetChatBox({
	text,
	placeholder,
	staysOpen,
	isAtEnd,
	onFocusInput,
	onOpenHeight,
	children,
}: {
	text: string;
	placeholder: string;
	/** It holds what one line can't show, such as files or an open menu. */
	staysOpen: boolean;
	/** The chat behind it shows its last message. */
	isAtEnd: boolean;
	onFocusInput: () => void;
	/** How tall it is when open, which is the room the chat leaves for it. */
	onOpenHeight?: (height: number) => void;
	children: ReactNode;
}) {
	const boxRef = useRef<HTMLDivElement | null>(null);
	const [contentRef, openHeight] = useHeight();
	const [place, setPlace] = useState<"away" | "opening" | "open">("open");
	/** During a press outside the box. The chat gives the box the keyboard back after one, which isn't the user opening it. */
	const isPressed = useRef(false);
	const [seenText, setSeenText] = useState(text);
	const open = () => setPlace((now) => (now === "away" ? "opening" : now));
	if (text !== seenText) {
		setSeenText(text);
		open();
	}
	if (place === "away" && isAtEnd) open();
	const isResting =
		place === "away" && !staysOpen && openHeight > RESTING_HEIGHT;
	const eases = place !== "open" || text === "";
	useLiquid(boxRef);

	useEffect(() => {
		if (place !== "opening") return;
		const timer = setTimeout(() => setPlace("open"), SPRINGS.list.ms);
		return () => clearTimeout(timer);
	}, [place]);

	useLayoutEffect(() => {
		if (openHeight > 0) onOpenHeight?.(openHeight);
	}, [openHeight, onOpenHeight]);

	useEffect(() => {
		if (isAtEnd || staysOpen) return;
		const onPress = (event: Event) => {
			const box = boxRef.current;
			const target = event.target as Element;
			if (!box || box.contains(target)) return;
			isPressed.current = true;
			const toEnd = target.closest(TO_END);
			if (toEnd && box.closest(CHAT)?.contains(toEnd)) return;
			setPlace("away");
		};
		window.addEventListener("pointerdown", onPress, { capture: true });
		return () =>
			window.removeEventListener("pointerdown", onPress, { capture: true });
	}, [isAtEnd, staysOpen]);

	useEffect(() => {
		// The keyboard comes back in the frame after the click.
		const onRelease = () =>
			requestAnimationFrame(() =>
				requestAnimationFrame(() => {
					isPressed.current = false;
				}),
			);
		const ends = ["pointerup", "pointercancel"] as const;
		for (const end of ends) window.addEventListener(end, onRelease);
		return () => {
			for (const end of ends) window.removeEventListener(end, onRelease);
		};
	}, []);

	const onPointerDown = (event: PointerEvent) => {
		open();
		if (!isResting || (event.target as Element).closest("button")) return;
		event.preventDefault();
		onFocusInput();
	};

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: it only watches the box inside it
		<div
			ref={boxRef}
			data-chat-box=""
			data-resting={isResting || undefined}
			className={cn(
				"group/chat-box relative min-h-9 max-h-(--chat-room) cursor-text rounded-[18px] [--chat-agent-fill:#b44f00] [--chat-agent:#db640e] motion-reduce:transition-none",
				eases ? "transition-[height]" : "transition-none",
			)}
			style={
				{
					height: isResting ? RESTING_HEIGHT : openHeight || undefined,
					transitionDuration: `${SPRINGS.list.ms}ms`,
					transitionTimingFunction: SPRINGS.list.easing,
				} as CSSProperties
			}
			onCompositionStart={open}
			onKeyDownCapture={(event) => {
				if (isTyping(event)) open();
			}}
			onFocus={() => {
				if (!isPressed.current) open();
			}}
			onPointerDown={onPointerDown}
		>
			{/* A layer of its own: a blur on the box would move the "@" menu, which is placed by the window. */}
			{[RING_CLASSNAME, FLEET_GLASS_CLASSNAME, LIGHT_CLASSNAME].map((layer) => (
				<div
					key={layer}
					className={cn(
						"pointer-events-none absolute inset-0 rounded-[inherit]",
						layer,
					)}
				/>
			))}
			<div className="absolute inset-0 overflow-clip rounded-[inherit]">
				<div className="absolute inset-x-0 bottom-0 max-h-(--chat-room) overflow-y-auto overscroll-contain [scrollbar-width:none]">
					<div ref={contentRef}>{children}</div>
				</div>
				<div
					aria-hidden="true"
					className={cn(
						"pointer-events-none absolute inset-x-0 bottom-0 flex h-9 items-center pr-10 pl-[41px] text-sm transition-opacity duration-150",
						isResting ? "opacity-100" : "opacity-0",
					)}
				>
					<span className={cn("truncate", !text && "text-muted-foreground")}>
						{text || placeholder}
					</span>
				</div>
			</div>
		</div>
	);
}
