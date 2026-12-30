import { cn } from "@superset/ui/utils";
import type { FleetAction } from "main/lib/fleet-actions";
import { type MouseEvent, useState } from "react";
import type { IconType } from "react-icons";
import {
	LuAppWindow,
	LuCheck,
	LuChevronDown,
	LuChevronUp,
	LuFileText,
	LuGlobe,
	LuLink,
	LuMessageCircle,
	LuMonitor,
	LuSettings,
	LuSmartphone,
	LuX,
} from "react-icons/lu";
import { canSendWords, type WordsView } from "../../utils/fleetWords";
import { keepsFocus } from "../../utils/swallowHeld";
import { isPlainNote, wordsNote } from "../../utils/wordsNote";
import { HeldKeyBox } from "../FleetOpenRow/components/HeldKeyBox";
import { CardButton } from "./components/CardButton";
import { CardWords } from "./components/CardWords";
import { SendButton } from "./components/SendButton";

/** What each kind of item is, and its mark. */
const KINDS: Record<string, { name: string; Icon: IconType; color: string }> = {
	page: { name: "Page", Icon: LuFileText, color: "[--hue:#006ed9]" },
	url: { name: "Link", Icon: LuLink, color: "[--hue:#006ed9]" },
	core: { name: "Tab in Core", Icon: LuGlobe, color: "[--hue:#006ed9]" },
	app: { name: "App", Icon: LuAppWindow, color: "[--hue:#6d727a]" },
	settings: { name: "Settings", Icon: LuSettings, color: "[--hue:#6d727a]" },
	screen: { name: "Screen", Icon: LuMonitor, color: "[--hue:#6d727a]" },
	iphone: {
		name: "Opens on your iPhone",
		Icon: LuSmartphone,
		color: "[--hue:#00892f]",
	},
	step: {
		name: "On your iPhone",
		Icon: LuSmartphone,
		color: "[--hue:#00892f]",
	},
	message: { name: "Message", Icon: LuMessageCircle, color: "[--hue:#6d727a]" },
};
const RETURN = "↩";
const OPEN_KEY = "⌃⌥O";
const OTHER = { name: "", Icon: LuLink, color: "[--hue:#6d727a]" };

const CORNER_BUTTON =
	"flex size-5 items-center justify-center rounded-full text-muted-foreground opacity-80 hover:bg-foreground/5 hover:text-foreground hover:opacity-100";

/** Two letters for a person's name, as the app draws one without a picture. */
const initials = (name: string) =>
	name
		.split(/\s+/)
		.map((part) => part.match(/\p{L}/u)?.[0] ?? "")
		.filter(Boolean)
		.slice(0, 2)
		.join("")
		.toUpperCase();

/** What a card shows of its item. One that isn't in front keeps what it last had. */
export interface CardLook {
	/** What a message would send, once the launcher has it. */
	words: WordsView | null;
	/** All of the message shows. Otherwise it goes from the app. */
	fits: boolean;
	/** The user's yes may send the words, and all of them show. */
	canSend: boolean;
	/** The launcher is getting a message's words. Until then the card has the ones it had. */
	isComing: boolean;
	/** The launcher is opening it. */
	isOpening: boolean;
	/** Return in the empty message box does what the blue button says. */
	hasReturn: boolean;
	/** ⌃⌥O opens this one. */
	hasKey: boolean;
}

export interface CardPresses {
	isAimed: (event: MouseEvent) => boolean;
	onOpen: () => void;
	onSend: (key: string, at: number) => void;
	/** Puts the next card in front, or the one before. */
	onTurn: (by: 1 | -1) => void;
	onPutAway: () => void;
	onReturnFocus: () => void;
}

/**
 * What the session prepared, as one of the app's cards. A message shows its exact
 * words, and the blue button sends them. Anything else opens. The words are
 * never in a label or a title, since error reports copy those.
 */
export function FleetOpenCard({
	action,
	look,
	place,
	count,
	isAimed,
	onOpen,
	onSend,
	onTurn,
	onPutAway,
	onReturnFocus,
}: CardPresses & {
	action: FleetAction;
	look: CardLook;
	/** Its place among them all, from 1. */
	place: number;
	count: number;
}) {
	const { hasWords, kind = "", label } = action;
	const { words, canSend, isComing, isOpening, hasReturn, hasKey } = look;
	/** Whether "Yes, send" showed its key when the user last could press it. */
	const [hadReturn, setHadReturn] = useState(hasReturn);
	if (canSend && hadReturn !== hasReturn) setHadReturn(hasReturn);
	const { name, Icon, color } = KINDS[kind] ?? OTHER;
	const key = words?.key ?? "";
	const state = isComing ? "loading" : (words?.state ?? null);
	const person = words?.person ?? "";
	const mark = person === "You" ? "" : initials(person);
	const isTooLong = !look.fits && words !== null && canSendWords(words);
	const note = isTooLong
		? "Too long to show whole here. Send it in the app."
		: state
			? wordsNote({ state, note: (!isComing && words?.note) || "" })
			: "";
	const isPlain =
		words === null || isComing || (!isTooLong && isPlainNote(words));
	const hasMessage = words !== null && words.words.length > 0;
	const canPutAway = state !== "sending" && state !== "sent";
	const step = (by: 1 | -1) => (
		<button
			type="button"
			data-fleet-card-step={by}
			aria-label={by === 1 ? "Next card" : "Previous card"}
			className={CORNER_BUTTON}
			{...keepsFocus}
			onClick={() => onTurn(by)}
		>
			{by === 1 ? (
				<LuChevronDown className="size-3" />
			) : (
				<LuChevronUp className="size-3" />
			)}
		</button>
	);
	const ends = (
		<div className="-mt-[4.5px] flex h-5 shrink-0 items-center gap-0.5">
			{count > 1 && (
				<HeldKeyBox
					className="flex items-center gap-0.5"
					onReturnFocus={onReturnFocus}
				>
					<span className="whitespace-nowrap px-1 text-[11px] text-muted-foreground tabular-nums">
						{place} of {count}
					</span>
					{step(-1)}
					{step(1)}
				</HeldKeyBox>
			)}
			{canPutAway ? (
				<HeldKeyBox onReturnFocus={onReturnFocus}>
					<button
						type="button"
						data-fleet-card-away=""
						aria-label="Put away"
						className={CORNER_BUTTON}
						{...keepsFocus}
						onClick={(event) => {
							if (isAimed(event)) onPutAway();
						}}
					>
						<LuX className="size-3" />
					</button>
				</HeldKeyBox>
			) : (
				<span className="size-5" />
			)}
		</div>
	);
	const canOpen = kind !== "step" && state !== "sent";
	const actions = (
		<div className="-mr-0.5 -mb-px ml-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-1.5">
			{canOpen && (
				<CardButton
					data-fleet-card-open=""
					isMain={!canSend && state !== "loading" && state !== "sending"}
					hint={
						// It stays as it was while the user's message goes.
						canSend || state === "sending"
							? undefined
							: hasReturn
								? RETURN
								: hasKey
									? OPEN_KEY
									: undefined
					}
					aria-keyshortcuts={hasKey ? "Control+Alt+O" : undefined}
					aria-disabled={isOpening}
					onReturnFocus={onReturnFocus}
					onClick={(event) => {
						if (isAimed(event)) onOpen();
					}}
				>
					{hasWords ? "Open in app" : isOpening ? "Opening" : "Open"}
				</CardButton>
			)}
			{canSend && (
				<SendButton
					// Other words get another button, so no press goes from one to the other.
					key={`send ${key}`}
					wordsKey={key}
					hint={hasReturn ? RETURN : undefined}
					onSend={onSend}
					onReturnFocus={onReturnFocus}
				/>
			)}
			{state === "loading" && words && canSendWords(words) && (
				// Room for "Yes, send" until the words are here again.
				<span aria-hidden className={hadReturn ? "w-[98px]" : "w-[77px]"} />
			)}
			{(state === "sending" || state === "sent") && (
				<output
					// In the place of "Yes, send" and as wide, so nothing beside it moves.
					className={cn(
						"flex h-6 items-center justify-center gap-1.5 rounded-full px-2.5 font-semibold text-xs",
						hadReturn ? "min-w-[98px]" : "min-w-[77px]",
						state === "sent"
							? "bg-black/6 text-foreground dark:bg-white/11"
							: "bg-[#0078ff]/55 text-white",
					)}
				>
					{state === "sent" && <LuCheck aria-hidden className="size-3.5" />}
					{state === "sent" ? "Sent" : "Sending"}
				</output>
			)}
		</div>
	);
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: a click on the words leaves the focus in the message box.
		<div
			// A narrow pane gives the mark's room to the words.
			className="@min-[22rem]/cards:pl-14 relative py-[9px] pr-2.5 pl-3"
			onMouseDown={keepsFocus.onMouseDown}
		>
			<span
				aria-hidden
				className={cn(
					"absolute top-[9px] left-3 @min-[22rem]/cards:flex hidden size-8 items-center justify-center rounded-full bg-[linear-gradient(to_bottom,color-mix(in_oklab,var(--hue),white_14%),var(--hue))] font-semibold text-white text-xs",
					hasMessage ? KINDS.message?.color : color,
				)}
			>
				{hasMessage && mark ? mark : <Icon className="size-[18px]" />}
			</span>
			<div className="flex min-w-0 items-start gap-1.5">
				{hasMessage ? (
					// Never cut: a yes is for this person on this network.
					<div
						data-fleet-recipient=""
						className="wrap-anywhere max-h-20 min-w-0 flex-1 overflow-y-auto font-bold text-[15px] text-foreground leading-5"
					>
						<bdi>To {person}</bdi>
						<span className="font-normal text-[13px] text-muted-foreground leading-none">
							{` · ${words.network}`}
						</span>
					</div>
				) : (
					<div className="line-clamp-2 min-w-0 flex-1 font-bold text-[15px] text-foreground leading-5">
						{label}
					</div>
				)}
				{ends}
			</div>
			{words && hasMessage && <CardWords words={words} />}
			{/* What went wrong is beside the buttons, so it adds no line that would move them. */}
			<div
				className={cn(
					"flex min-w-0 gap-x-2.5 gap-y-1.5",
					hasMessage
						? "mt-1.5 flex-wrap items-center"
						: "min-h-[23px] items-start",
				)}
			>
				{note ? (
					<output
						className={cn(
							"wrap-anywhere line-clamp-2 min-w-0 text-[13px] leading-[18px]",
							hasMessage && "flex-[1_1_9rem]",
							isPlain
								? "text-muted-foreground"
								: "text-amber-700 dark:text-amber-400",
						)}
					>
						{note}
					</output>
				) : (
					!hasMessage &&
					name && (
						<span className="truncate text-[13px] text-foreground/85 leading-5">
							{name}
						</span>
					)
				)}
				{actions}
			</div>
		</div>
	);
}
