import { Kbd } from "@superset/ui/kbd";
import { cn } from "@superset/ui/utils";
import type { FleetAction } from "main/lib/fleet-actions";
import { type MouseEvent, useLayoutEffect, useRef } from "react";
import { LuCheck, LuPaperclip } from "react-icons/lu";
import {
	canSendWords,
	isGoing,
	type WordsView,
} from "../../../../utils/fleetWords";
import { keepsFocus, swallow } from "../../../../utils/swallowHeld";
import { showWords, wereWordsRead } from "../../../../utils/wordsOnScreen";
import { useOpenAction } from "../../hooks/useOpenAction";
import { HeldKeyBox } from "../HeldKeyBox";
import { WordsLine } from "./components/WordsLine";
import { useFitsLine } from "./hooks/useFitsLine";

/** The least room for a header, a line of words and the actions, each on its own line. */
const FULL_HEIGHT = 92;
/** A note's or a file's line. */
const EXTRA_LINE = 24;
/** The second lines of a long name, a long note and the files. */
const SECOND_LINES = 60;
/** The last character keeps ↩ from drawing as an emoji. */
const SEND_KEYS = "⌥↩\uFE0E";
const ACTION =
	"-outline-offset-2 flex h-7 min-w-0 items-center gap-2 px-2 text-foreground text-sm hover:bg-muted aria-disabled:opacity-50";
const KEY = "w-10 shrink-0 px-0";
/** Yes, send stands out by its key, or by this fill while no key shows. */
const FILL = "rounded-sm bg-primary px-1.5 text-primary-foreground";
const NARROW_FILL =
	"@max-[35rem]/strip:rounded-sm @max-[35rem]/strip:bg-primary @max-[35rem]/strip:px-1.5 @max-[35rem]/strip:text-primary-foreground";

const CHANGED = "The words changed";
const UNSURE = "May have gone. Check the app.";

/** The launcher's note in any state, with what the state itself has to say. */
function noteOf({ state, note }: WordsView, isShort = false): string {
	switch (state) {
		case "loading":
			return note || "Getting the message from the app";
		case "changed": {
			const changed = isShort ? "Changed" : CHANGED;
			return note && note !== CHANGED ? `${changed}. ${note}` : changed;
		}
		case "refused":
			return note || "It wasn't sent";
		case "unsure":
			return note && note !== UNSURE ? `${UNSURE} ${note}` : UNSURE;
		case "error":
			return note || "The app didn't give the message";
		default:
			return note;
	}
}

/**
 * The exact words an item would send, over the row, and the only way to send
 * them. Eight lines show, or as many as fit, and the rest scrolls. With no room
 * for that it is one line, which sends them only when all of them are on it.
 * The words are never in a label or a title, since error reports copy those.
 */
export function OpenWords({
	action,
	words,
	hasSendKey,
	hasPeerKey,
	room,
	className,
	isAimed,
	onSend,
	onReturnFocus,
}: {
	/** The item that sends them. */
	action: FleetAction;
	words: WordsView;
	/** ⌥↩ in the terminal under it sends them. */
	hasSendKey: boolean;
	/** ⌃⌥O opens this item in the app. */
	hasPeerKey: boolean;
	/** The height there is over the row. */
	room: number | undefined;
	className: string;
	isAimed: (event: MouseEvent) => boolean;
	onSend: () => void;
	onReturnFocus: () => void;
}) {
	const { key, state, person, network, files } = words;
	const memo = useOpenAction(action, isAimed);
	const note = noteOf(words);
	const height =
		FULL_HEIGHT + (note ? EXTRA_LINE : 0) + (files.length ? EXTRA_LINE : 0);
	const isCompact = room !== undefined && room < height;

	const lineRef = useRef<HTMLDivElement>(null);
	const { fits, isFitting } = useFitsLine(lineRef, isCompact);
	// On one line nothing shows that there is more, so all of it must be there.
	const isWhole = !isCompact || fits;
	const canSend = canSendWords(words);
	const isCut = canSend && !isWhole;
	// biome-ignore lint/correctness/useExhaustiveDependencies: the user reads the same words anew in another state.
	useLayoutEffect(
		() => showWords(key, () => isWhole && (!isCompact || isFitting())),
		[key, state, isWhole, isCompact],
	);
	/** The press on the send button began when these words had been read. */
	const isPressed = useRef(false);

	const isTight = room !== undefined && room < height + SECOND_LINES;
	const lineClamp = isTight ? "truncate" : "wrap-anywhere line-clamp-2";
	const isPlain =
		state === "loading" || isGoing(words) || (state === "ready" && canSend);
	const noteColor = isPlain
		? "text-muted-foreground"
		: "text-amber-700 dark:text-amber-400";
	const count = words.words.length;
	// Never cut: a yes is for this person on this network.
	const recipient = (isHidden = false) =>
		(person || network) && (
			<span
				data-fleet-recipient={isHidden ? undefined : ""}
				className="mr-2 font-medium text-foreground text-sm"
			>
				{person && <bdi className="mr-1.5">To {person}</bdi>}
				<bdi className="font-normal text-muted-foreground text-xs">
					{network}
				</bdi>
			</span>
		);
	const sendLabel = (
		<>
			{hasSendKey && (
				<Kbd
					className={cn(
						KEY,
						"bg-primary text-primary-foreground",
						isCompact && "@max-[35rem]/strip:hidden",
					)}
				>
					{SEND_KEYS}
				</Kbd>
			)}
			<span className={cn(!hasSendKey && FILL, isCompact && NARROW_FILL)}>
				Yes, send
			</span>
		</>
	);
	const peerLabel = (
		<>
			{hasPeerKey && (
				<Kbd
					className={cn(
						KEY,
						"border border-muted-foreground/40 bg-transparent",
						isCompact && "@max-[35rem]/strip:hidden",
					)}
				>
					⌃⌥O
				</Kbd>
			)}
			<span className="truncate">Open in app</span>
		</>
	);
	// The row under it opens the app too.
	const peerClassName = cn("min-w-0", isCompact && "@max-[26rem]/strip:hidden");
	const peerButton = (
		<HeldKeyBox
			className={isCut ? "shrink-0" : peerClassName}
			onReturnFocus={onReturnFocus}
		>
			<button
				type="button"
				data-fleet-words-app=""
				aria-keyshortcuts={hasPeerKey ? "Control+Alt+O" : undefined}
				aria-disabled={memo.isPending}
				className={cn(ACTION, "w-full")}
				{...keepsFocus}
				onClick={memo.onClick}
			>
				{peerLabel}
			</button>
		</HeldKeyBox>
	);
	const actions = (
		<div className="flex h-7 max-w-full shrink-0 items-center">
			{canSend && (
				<HeldKeyBox className="shrink-0" onReturnFocus={onReturnFocus}>
					<button
						type="button"
						data-fleet-send-words=""
						aria-keyshortcuts={hasSendKey ? "Alt+Enter" : undefined}
						className={cn(ACTION, "font-medium")}
						{...keepsFocus}
						onKeyDown={(event) => {
							// A held Return clicks the button again each time it repeats.
							if (event.repeat) return swallow(event.nativeEvent);
							isPressed.current = wereWordsRead(key);
							keepsFocus.onKeyDown(event);
						}}
						onMouseDown={(event) => {
							isPressed.current = wereWordsRead(key) && isAimed(event);
							keepsFocus.onMouseDown(event);
						}}
						onClick={(event) => {
							const isMeant = isPressed.current && isAimed(event);
							isPressed.current = false;
							if (isMeant) onSend();
						}}
					>
						{sendLabel}
					</button>
				</HeldKeyBox>
			)}
			{(state === "sending" || state === "sent") && (
				<output className="flex shrink-0 items-center gap-2 px-2 text-muted-foreground text-sm">
					{state === "sent" && (
						<LuCheck aria-hidden className="size-3.5 text-foreground" />
					)}
					{state === "sent" ? "Sent" : "Sending"}
				</output>
			)}
			{state !== "sent" && peerButton}
		</div>
	);
	const box = {
		"data-fleet-words": state,
		// Session recordings and click capture skip it.
		className: cn("ph-no-capture", className),
		// A click on the words leaves the focus in the terminal, where ⌥↩ is.
		onMouseDown: keepsFocus.onMouseDown,
	};

	if (isCompact) {
		const line = { words, note: noteOf(words, true), noteClassName: noteColor };
		return (
			<section aria-label="Message to send" {...box}>
				<div className="relative">
					{isCut && (
						<WordsLine
							{...line}
							className="absolute inset-0"
							wordsClassName="@max-[26rem]/strip:hidden min-w-0"
							recipient={recipient()}
						>
							<output className="mr-auto shrink-0 pl-2 text-muted-foreground text-xs">
								Too long to show here
							</output>
							{peerButton}
						</WordsLine>
					)}
					<WordsLine
						{...line}
						wordsClassName="min-w-24"
						wordsRef={lineRef}
						isHidden={isCut}
						recipient={recipient(isCut)}
					>
						{isCut ? (
							<div className="flex h-7 max-w-full shrink-0 items-center">
								<span className={cn(ACTION, "shrink-0 font-medium")}>
									{sendLabel}
								</span>
								<span className={cn(ACTION, peerClassName)}>{peerLabel}</span>
							</div>
						) : (
							actions
						)}
					</WordsLine>
				</div>
			</section>
		);
	}
	return (
		<section aria-label="Message to send" {...box}>
			<div className="flex flex-col" style={{ maxHeight: room }}>
				{(person || network) && (
					<div
						className={cn(
							"wrap-anywhere mx-2 my-1 shrink-0 overflow-y-auto leading-5",
							isTight ? "max-h-5" : "max-h-10",
						)}
					>
						{recipient()}
					</div>
				)}
				{note && (
					<output
						className={cn(
							"min-h-6 shrink-0 px-2 py-1 text-xs",
							lineClamp,
							noteColor,
						)}
					>
						{note}
					</output>
				)}
				{count > 0 && (
					// Eight lines and the padding of one message.
					<div
						data-fleet-words-scroll=""
						className="mx-2 mb-1 max-h-42 min-h-7 space-y-1 overflow-y-auto"
					>
						{words.words.map((text, n) => (
							<p
								// biome-ignore lint/suspicious/noArrayIndexKey: two messages may have the same words.
								key={n}
								dir="auto"
								data-fleet-message=""
								className="wrap-anywhere min-h-7 whitespace-pre-wrap rounded-md bg-muted/60 px-2 py-1 text-foreground text-sm leading-5"
							>
								{text}
							</p>
						))}
					</div>
				)}
				{files.length > 0 && (
					<ul
						className={cn(
							"mb-1 flex shrink-0 flex-col overflow-y-auto px-2 text-muted-foreground text-xs",
							isTight ? "max-h-5" : "max-h-10",
						)}
					>
						{files.map((name) => (
							<li key={name} className="flex min-w-0 items-center gap-2 py-0.5">
								<LuPaperclip aria-hidden className="size-3.5 shrink-0" />
								<span className="wrap-anywhere">{name}</span>
							</li>
						))}
					</ul>
				)}
				{actions}
			</div>
		</section>
	);
}
