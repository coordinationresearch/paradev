import { toast } from "@superset/ui/sonner";
import { cn } from "@superset/ui/utils";
import type { Terminal } from "@xterm/xterm";
import type { FleetSuggestions } from "main/lib/fleet-asks";
import type { FleetLaunchReply } from "main/lib/fleet-launch";
import {
	type MouseEvent,
	type RefObject,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { electronTrpc } from "renderer/lib/electron-trpc";
import {
	inputKind,
	onTerminalInput,
} from "renderer/lib/terminal/terminal-typed-keys";
import {
	draftOf,
	isTerminalDraftEmpty,
	useIsDraftEmpty,
} from "../../../workspace/$workspaceId/hooks/usePaneRegistry/components/TerminalPane/components/TerminalRichInput/terminalDrafts";
import { useAim } from "../../hooks/useAim";
import { useOpenList } from "../../hooks/useOpenList";
import type { TypeAnswer } from "../../hooks/useTypeAnswer";
import { useWordsPress } from "../../hooks/useWordsPress";
import { useChatDraftsStore } from "../../utils/chatDrafts";
import { drawnRow } from "../../utils/drawnRow";
import { actionPlace } from "../../utils/fleetActions";
import {
	askPlace,
	type FleetPick,
	type FleetQuestion,
	type FleetSendResult,
	shownAsk,
	TAKE,
	useFleetAsksStore,
	wordsKey,
} from "../../utils/fleetAsks";
import { isPromptEmpty, usePromptsStore } from "../../utils/prompts";
import { useWaitingMessagesStore } from "../../utils/waitingMessages";
import { areWordsAround } from "../../utils/wordsOnScreen";
import { FleetOpenRow } from "../FleetOpenRow";
import { ReturnsFocus } from "../ReturnsFocus";
import { ChatAnswer } from "./components/ChatAnswer";
import { MissedAnswer } from "./components/MissedAnswer";
import { MoreAnswers } from "./components/MoreAnswers";
import { PromptAnswer } from "./components/PromptAnswer";
import { SendingAnswer } from "./components/SendingAnswer";
import { focusAtEnd, SuggestionEditor } from "./components/SuggestionEditor";
import { SuggestionRow } from "./components/SuggestionRow";
import { useDraftDrawn } from "./hooks/useDraftDrawn";
import { useMeantReturn } from "./hooks/useMeantReturn";
import { useMoreAnswers } from "./hooks/useMoreAnswers";
import { usePromptLine } from "./hooks/usePromptLine";
import { useSentAnswer } from "./hooks/useSentAnswer";
import { useShownAnswer } from "./hooks/useShownAnswer";
import { useSteadySuggestions } from "./hooks/useSteadySuggestions";
import { useStripAction } from "./hooks/useStripAction";
import { type StripKey, useStripKeys } from "./hooks/useStripKeys";
import { isKeyTaken } from "./utils/isKeyTaken";

/** A suggested answer's row, and what a press on it sends. */
interface AnswerRow {
	pick: FleetPick & { set: string };
	sends: boolean;
}

/** The suggested answers, with the edit that wasn't sent in place of its own. */
function answerRows(
	suggestions: FleetSuggestions | undefined,
	edited: FleetPick | null,
): AnswerRow[] {
	const rows = (suggestions?.items ?? []).map(({ n, text, sends }) => ({
		pick: { n, set: suggestions?.set ?? "", text, edited: false },
		sends,
	}));
	if (!edited?.set) return rows;
	const row = { pick: { ...edited, set: edited.set }, sends: true };
	return [...rows.filter(({ pick }) => pick.n !== edited.n), row].toSorted(
		(a, b) => a.pick.n - b.pick.n,
	);
}

/** A Return this soon after the one that sent the answer is the same press to the user. */
const AGAIN_MS = 1_000;

/** An answer as one line of plain text, so nothing in it presses a key, a Return least of all. */
const asTyped = (text: string) => text.replace(/\p{Cc}+/gu, " ");

/** The line's height, and a little over it. */
const LINE_ROOM = 32;

/** Undefined is a call that broke, and null a launcher that never took it. */
function sendResult(
	reply: FleetLaunchReply | null | undefined,
): FleetSendResult {
	if (reply === null) {
		const why = "The launcher didn't answer";
		return { isSent: false, why, uncertain: false };
	}
	// Without a clear word back it may have gone through.
	if (reply?.op !== "answer") {
		return { isSent: false, why: null, uncertain: true };
	}
	if (reply.sent && !reply.uncertain) return { isSent: true };
	return { isSent: false, why: reply.why, uncertain: reply.uncertain };
}

/** A tab or workspace the user left keeps its terminal in an inert box. The chat view makes only the terminal's own box inert. */
function isOffScreen(terminal: Terminal | null, surface: Element | null) {
	const element = terminal?.element;
	if (!element) return false;
	const around = surface?.contains(element) ? surface.parentElement : element;
	return !element.isConnected || around?.closest("[inert]") != null;
}

/** Opaque, since the terminal's text is behind it. An outline takes no room, so the keys line up with the line's, and the ring hides that text at the corners. */
const OVER_TERMINAL =
	"absolute inset-x-0 z-10 overflow-y-auto rounded-md bg-popover ring-2 ring-background outline -outline-offset-1 outline-border";

/** A part of the line. It's as wide as its words, and opaque like what opens over it. */
export const PILL =
	"pointer-events-auto min-w-0 rounded-md bg-popover outline -outline-offset-1 outline-border";

/**
 * The agent's recommendation in its own empty input box, drawn as text the user has
 * selected: Return sends it, and typing takes its place until the user erases that.
 * When that box isn't on the screen, it's in the line instead, for ⌥↩. With the
 * chat view over the terminal, the chat's own message box is that box. ↓ and ↑
 * swap the other answers into it, Return sends the one the user sees, and → leaves it
 * there as the user's own text to edit.
 *
 * One line over a terminal's bottom right corner: what its session prepared to
 * open, then the recommendation or how many more answers there are, each one
 * key from done. It takes no room, so the terminal never moves or changes size as they come and go, and
 * nothing is left blank for it. Agents keep their status at the left there. In
 * a narrow pane the line drops words before it covers more of that. With the
 * recommendation in the line, up to three
 * answers Fleet suggests open over the terminal while the user holds ⌥, points at
 * their count or clicks it. An answer the user edits and one that wasn't sent show
 * over it too.
 *
 * While the words of a message the user may send show over the Open row, they are all
 * that ⌥↩ sends, so every answer in the workspace is hidden.
 *
 * A press takes the answers away at once, and they come back only when the
 * answer didn't surely go. The one the user sent stays in the box, fainter, until the
 * agent starts. The terminal's Mac types it when it's sure that the
 * agent still waits on this question. Otherwise the launcher sends it, after
 * its own check of the screen. Nothing goes to the terminal without a press, and
 * what is drawn in the box isn't in the terminal. A
 * message the user wrote while the Mac was away is the user's answer, so no answers show
 * beside it.
 */
export function FleetSuggestionStrip({
	hostId,
	workspaceId,
	terminalId,
	terminal,
	surfaceRef,
	fieldRef,
	typeAnswer,
	isCovered = false,
	chatField = null,
	chatFocusRef,
}: {
	/** Null until this window knows which Mac the workspace is on. */
	hostId: string | null;
	workspaceId: string;
	terminalId: string;
	terminal: Terminal | null;
	/** The box the terminal is drawn in. */
	surfaceRef: RefObject<HTMLElement | null>;
	/** The open answer's field, so the pane can give it the focus. */
	fieldRef: RefObject<HTMLTextAreaElement | null>;
	typeAnswer: TypeAnswer;
	/** The chat view is over the terminal, so the terminal's keys don't reach the strip. */
	isCovered?: boolean;
	/** The chat view's message field, while its agent waits for a message. */
	chatField?: HTMLElement | null;
	/** Puts the keyboard in the chat view's message box. */
	chatFocusRef?: RefObject<(() => void) | null>;
}) {
	const place = hostId && askPlace(hostId, workspaceId, terminalId);
	const hasMessage = useWaitingMessagesStore(
		({ messages }) => messages[terminalId] !== undefined,
	);
	const listed = useFleetAsksStore((state) =>
		hasMessage ? null : shownAsk(state, place),
	);
	const isDraftEmpty = useIsDraftEmpty(terminalId);
	// What the user writes in the chat takes the place of the answer that was in its box, until the user erases it.
	const [inChatBox, setInChatBox] = useState<string | null>(null);
	const [fitsPrompt, setFitsPrompt] = useState(true);
	const isTypedOver =
		isCovered && !isDraftEmpty && fitsPrompt && listed?.key === inChatBox;
	const ask = isTypedOver ? null : listed;
	const miss = useFleetAsksStore((state) =>
		place === null ? undefined : state.missed.get(place),
	);
	const editing = useFleetAsksStore((state) =>
		place === null ? undefined : state.editing.get(place),
	);
	const written = useFleetAsksStore((state) =>
		miss ? state.written.get(wordsKey(miss.ask, miss.pick)) : undefined,
	);
	const suggestions = useSteadySuggestions(ask);
	const isOffered =
		miss !== undefined &&
		!miss.uncertain &&
		(editing?.ask ?? ask)?.key === miss.ask.key;
	// ⌥↩ is a new line in the message the user is typing.
	const hasKeys = useFleetAsksStore(
		({ drafts }) => !isCovered && (place === null || !drafts.has(place)),
	);
	const rows = answerRows(
		suggestions,
		isOffered && miss.pick.edited
			? { ...miss.pick, text: written?.trim() || miss.pick.text }
			: null,
	);

	const { mutateAsync } = electronTrpc.window.askFleetLaunch.useMutation();
	const askLauncher = async (
		{ hostId, workspace, terminal, id, hash }: FleetQuestion,
		{ n, set, text, edited }: FleetPick,
	) => {
		const press = { hostId, workspace, terminal, id, hash };
		return sendResult(
			await mutateAsync(
				set === null
					? { op: "answer", action: "take", ...press }
					: {
							op: "answer",
							action: "suggested",
							...press,
							set,
							n,
							text,
							edited,
						},
			),
		);
	};
	const hasEmptyPrompt = usePromptsStore((state) =>
		isPromptEmpty(state, place),
	);
	const send = async (ask: FleetQuestion, pick: FleetPick) =>
		(await typeAnswer(ask, pick)) ?? (await askLauncher(ask, pick));
	const press = async (pick: FleetPick, isReturn = false) => {
		if (useWaitingMessagesStore.getState().messages[terminalId]) return;
		const { startSend, endSend } = useFleetAsksStore.getState();
		const offered = ask && !editing ? [TAKE, ...rows.map((r) => r.pick.n)] : [];
		const pressed = place && startSend(place, pick, offered);
		if (!pressed) return;
		const before = usePromptsStore.getState().prompts.get(place);
		// An answer that isn't sent says so where the list is.
		if (isListOpen) list.setOpen(false);
		const result = await send(pressed, pick).catch(() => sendResult(undefined));
		endSend(pressed, result);
		const { prompts, typed, forget } = usePromptsStore.getState();
		// The user's answer may still be in the box.
		if (!result.isSent && result.uncertain) forget(place);
		// The box was empty, so this Return is all the user typed there.
		if (result.isSent && isReturn && prompts.get(place) === before) {
			forget(place);
			typed(place, "\r");
		}
		if (result.isSent || !isOffScreen(terminal, surfaceRef.current)) return;
		toast.warning(
			result.uncertain
				? "An answer may not have been sent"
				: "An answer wasn't sent",
			{ description: result.why ?? undefined },
		);
	};

	const open = ({ pick }: AnswerRow) => {
		if (!ask) return;
		const { set, n, text } = pick;
		// The next key the user types is for the field, so it has the focus before that.
		flushSync(() => useFleetAsksStore.getState().edit({ ask, set, n, text }));
		if (fieldRef.current) focusAtEnd(fieldRef.current);
	};

	const action = useStripAction({
		hostId,
		workspaceId,
		terminalId,
		surfaceRef,
	});
	const openPlace = hostId === null ? null : actionPlace(hostId, workspaceId);
	const openList = useOpenList(openPlace);
	const words = useWordsPress();
	// An answer beside the words would have the same key.
	const hasWords = openList.words !== null;
	const isEditing = editing !== undefined && !hasWords;
	// The field the user types in is where the list would open, so the row has the next item alone.
	const list =
		action && isEditing
			? { ...openList, items: [action], isOpen: false }
			: openList;
	const isListOpen = list.isOpen && action !== null;
	const question = ask && `${ask.ask}\n${ask.recommendation}`;
	const answers = `${ask?.key}\n${question}\n${suggestions?.set}`;
	const shown = useShownAnswer(
		answers,
		rows.map(({ pick }) => pick.n),
		() => more.openToRead(),
	);

	// "Not sent" shows where the box is, so the answer is in the line beside it.
	const canFill = ask !== null && !editing && !miss && !hasWords;
	const sent = useSentAnswer(place);
	const isInChat = useFleetAsksStore(
		({ landed }) => isCovered && landed.has(terminalId),
	);
	const isSent =
		sent.text !== null && !isInChat && !listed && !editing && !hasWords;
	const hasPrompt = (canFill || isSent) && hasKeys;
	const chatBox =
		(canFill || isSent) && isCovered && isDraftEmpty ? chatField : null;
	if (chatBox && ask && inChatBox !== ask.key) setInChatBox(ask.key);
	const prompt = usePromptLine({
		terminal,
		surfaceRef,
		isWanted: hasPrompt,
	});
	const isBoxDrawn =
		(chatBox !== null || (hasKeys && prompt.line !== null)) && fitsPrompt;
	const isInPrompt = canFill && isBoxDrawn;
	sent.drawn(isSent && isBoxDrawn);
	// The box the user's keys go to.
	const keysRef = useMemo(
		() => (isCovered ? { current: chatField } : surfaceRef),
		[isCovered, chatField, surfaceRef],
	);
	const more = useMoreAnswers({
		answers:
			!ask || editing || isListOpen || hasWords || rows.length === 0
				? null
				: answers,
		// ⌥ is the message box's own in the chat.
		opensByKey: !isInPrompt && !isCovered,
		surfaceRef: keysRef,
	});
	/** Read again at a key, which may come before the last change is drawn. */
	const isBoxEmpty = () =>
		isCovered ? isTerminalDraftEmpty(terminalId) : prompt.isEmpty();
	const isPromptHidden = isListOpen || more.isOpen;
	useDraftDrawn(terminal, place);
	const { isFocused, isMeant, restart } = useMeantReturn(
		keysRef,
		// The Return that closes what hides the answer comes too soon to send it.
		isInPrompt && !isPromptHidden ? `${ask.key}\n${question}` : null,
	);

	const returnedAt = useRef(Number.NEGATIVE_INFINITY);
	const shownRow = rows.find(({ pick }) => pick.n === shown.n);
	const shownText = shownRow?.pick.text ?? ask?.recommendation ?? "";

	/** Whether another question took this one's place since the strip was drawn. */
	const isReplaced = (live: FleetQuestion) =>
		live.key !== ask?.key || live.recommendation !== ask.recommendation;

	/** The answer becomes the user's own text in the box, with nothing sent. */
	const edit = (text: string) => {
		if (!isBoxEmpty()) return;
		if (isCovered) draftOf(terminalId).textStore.set(text);
		else terminal?.input(asTyped(text), true);
	};

	const onArrow = (arrow: NonNullable<StripKey["arrow"]>): boolean => {
		if (!isInPrompt || isListOpen || !isBoxEmpty()) return false;
		const live = shownAsk(useFleetAsksStore.getState(), place);
		if (!live) return false;
		if (isReplaced(live)) return true;
		// What is open hides the box, so the key only closes it.
		if (more.wereOpen()) {
			more.close();
			return true;
		}
		if (arrow !== "right") return shown.step(arrow === "down" ? 1 : -1);
		edit(shownText);
		return true;
	};

	/** Whether the key was meant for the strip. */
	const onKey = ({ n, isEdit, isPlain, arrow }: StripKey): boolean => {
		if (arrow) return !hasWords && !areWordsAround() && onArrow(arrow);
		const state = useFleetAsksStore.getState();
		// Return never sends the words, so it goes on to the terminal under them.
		if (!isPlain && (hasWords || areWordsAround())) {
			// It's a new line in a prompt that may have text.
			if (n === TAKE && !isPromptEmpty(usePromptsStore.getState(), place)) {
				return false;
			}
			// Only the terminal under the words sends them. Nothing else gets the key.
			if (n === TAKE && hasWords && action && !isCovered) words.send();
			return n === TAKE || rows.some(({ pick }) => pick.n === n);
		}
		if (!place || state.editing.has(place)) return false;
		const sending = state.sending.get(place);
		// The user may press again before the user sees that the strip has gone.
		if (sending) {
			if (!isPlain) return sending.offered.includes(n);
			// Later in a slow send it's for what the agent shows by then.
			return performance.now() - returnedAt.current < AGAIN_MS;
		}
		const live = shownAsk(state, place);
		if (!ask || !live) return false;
		if (isReplaced(live)) return true;
		if (isPlain) {
			if (!isInPrompt || !isBoxEmpty()) return false;
			// What is open hides the answer, so this Return only closes it.
			if (isPromptHidden) {
				list.setOpen(false);
				more.close();
				return true;
			}
			// The one that closed the words, or came right after them, isn't for the answer.
			if (!isMeant() || areWordsAround()) return true;
			returnedAt.current = performance.now();
		}
		const isInBox = isInPrompt && !isPromptHidden;
		if (n === TAKE && !(isInBox && shownRow)) {
			const pick = { n, set: null, text: ask.recommendation, edited: false };
			void press(pick, isPlain && !isCovered);
			return true;
		}
		const row = n === TAKE ? shownRow : rows.find(({ pick }) => pick.n === n);
		if (!row) return false;
		if (isInBox) {
			// One the user can't see yet comes into view first.
			if (row !== shownRow) shown.show(n);
			if (isEdit || (row === shownRow && !row.sends)) edit(row.pick.text);
			else if (row === shownRow) void press(row.pick, isPlain && !isCovered);
			return true;
		}
		// The user can't see that answer yet, so its key sends nothing and types nothing.
		if (isListOpen) return true;
		if (!more.isOpen) {
			more.openToRead();
			return true;
		}
		if (isEdit || !row.sends) open(row);
		else void press(row.pick);
		return true;
	};
	useStripKeys(keysRef, (key) => {
		// The chat's message box has its own use for ⌥↩ and ⌥1 to ⌥3.
		if (isCovered && !key.isPlain) return false;
		const { drafts } = useFleetAsksStore.getState();
		return place !== null && !drafts.has(place) && onKey(key);
	});

	useEffect(() => {
		if (!terminal || !place) return;
		const input = onTerminalInput(terminal, (data, isTyped) => {
			if (inputKind(data, isTyped) !== "keys") return;
			usePromptsStore.getState().typed(place, data);
			// On a full screen the wheel sends arrows, as if the user had typed them.
			if (window.event?.type === "wheel") return;
			restart();
			useFleetAsksStore.getState().typed(place, data);
			useChatDraftsStore.getState().typed(workspaceId, terminalId, data);
		});
		return () => input.dispose();
	}, [terminal, place, workspaceId, terminalId, restart]);

	// The chat view writes to the prompt too.
	useEffect(() => {
		if (place && isCovered) usePromptsStore.getState().forget(place);
	}, [place, isCovered]);

	const answersDrawn = editing
		? null
		: `${question}\n${suggestions?.set}\n${miss !== undefined}\n${isInPrompt}`;
	const drawn = `${drawnRow(action, list)}\n${hasWords}\n${answersDrawn}`;
	const isAimed = useAim(drawn);
	const isMoreAimed = useAim(`${drawn}\n${more.isOpen}`);
	const aimed =
		(press: () => void, isMeant = isAimed) =>
		(event: MouseEvent) => {
			if (isMeant(event)) press();
		};
	const isPromptAimed = useAim(
		isInPrompt
			? `${isCovered} ${prompt.line?.left} ${prompt.line?.top} ${shown.n}`
			: undefined,
	);
	const inBox = (ask || isSent) && {
		text: ask ? shownText : (sent.text ?? ""),
		isSending: !ask,
		place: shown.place,
		count: shown.count,
		// Fainter while the box doesn't have the keys, as selected text is elsewhere.
		highlight:
			(isFocused && terminal?.options.theme?.selectionBackground) ||
			"color-mix(in srgb, currentColor 8%, transparent)",
		isFocused,
		isShown: fitsPrompt,
		onFit: (fits: boolean) => {
			if (!ask) return fits ? undefined : sent.toLine();
			if (shown.n === TAKE) return setFitsPrompt(fits);
			if (!fits) shown.passTooLong();
		},
		onNext: shown.next,
		onPress: aimed(
			() => onKey({ n: TAKE, isEdit: false }),
			(event) => isMeant() && isPromptAimed(event),
		),
	};
	const boxKey = ask ? `${question}\n${shown.n}` : sent.text;
	const aimedMore = (press: () => void) => aimed(press, isMoreAimed);

	// What is taller than the line is drawn over the terminal, in the box that clips it.
	const [over, setOver] = useState<HTMLElement | null>(null);
	useLayoutEffect(() => {
		setOver(surfaceRef.current?.parentElement ?? null);
	}, [surfaceRef]);

	const { dismiss, endEdit, write } = useFleetAsksStore.getState();
	const giveFocusBack = () =>
		isCovered ? chatFocusRef?.current?.() : terminal?.focus();
	const notice = place && miss && (
		<ReturnsFocus onReturn={giveFocusBack}>
			<MissedAnswer
				miss={miss}
				isOffered={isOffered}
				onDismiss={() => dismiss(place)}
			/>
		</ReturnsFocus>
	);
	const hasAnswer = ask !== null && !editing && !hasWords;
	const isInLine = hasAnswer && (!isInPrompt || more.isOpen);
	const recommended = ask && (
		<SuggestionRow
			n={TAKE}
			text={ask.recommendation}
			hasKeys={hasKeys}
			onPress={(isInPrompt ? aimedMore : aimed)(() =>
				onKey({ n: TAKE, isEdit: false }),
			)}
		/>
	);
	const overTerminal = cn(
		OVER_TERMINAL,
		action || isInLine
			? "bottom-8 max-h-[min(80%,calc(100%-2rem))]"
			: "bottom-0 max-h-[80%]",
	);
	return (
		<div data-fleet-strip="" className="relative z-10 h-0 shrink-0">
			<div className="@container/strip pointer-events-none absolute inset-x-0 bottom-0 flex justify-end gap-1">
				{(more.isOpen || (isEditing && action)) && (
					// Half a row of the terminal would show under what is open.
					<div className="-top-1 -z-10 absolute inset-x-0 bottom-0 bg-background" />
				)}
				{action && (
					<FleetOpenRow
						key={openPlace}
						className={cn(
							PILL,
							isListOpen
								? isInLine
									? "@min-[60rem]/strip:max-w-[54%] shrink-0"
									: "max-w-full"
								: hasWords
									? "max-w-full"
									: hasAnswer && !isInPrompt
										? "@min-[70rem]/strip:max-w-[35%] shrink-0"
										: "@min-[60rem]/strip:max-w-[50%] max-w-[70%]",
						)}
						isBesideAnswer={hasAnswer && !isInPrompt}
						action={action}
						list={list}
						hasSendKey={hasKeys && hasEmptyPrompt && !isKeyTaken(TAKE)}
						isAimed={isAimed}
						isTerminal={(target) =>
							surfaceRef.current?.contains(target) ?? false
						}
						findPane={() => surfaceRef.current?.parentElement}
						onSendWords={words.send}
						onCloseWords={words.close}
						onReturnFocus={giveFocusBack}
					/>
				)}
				{sent.isInLine && <SendingAnswer className={PILL} />}
				{isInLine && (
					<ReturnsFocus
						// A click that began on another question isn't for this one.
						key={question}
						className={cn(
							PILL,
							"@min-[30rem]/strip:max-w-[50%] @min-[60rem]/strip:max-w-[45%] flex max-w-[75%] h-7 overflow-hidden",
						)}
						onReturn={giveFocusBack}
					>
						{!isInPrompt && recommended}
						{rows.length > 0 && (
							<MoreAnswers
								count={rows.length}
								hasKeys={hasKeys}
								isAlone={isInPrompt}
								isHidden={isListOpen}
								more={more}
								over={over}
								className={overTerminal}
							>
								{notice}
								{/* What is open here hides the agent's box. */}
								{isInPrompt && <div className="flex h-8">{recommended}</div>}
								{rows.map(({ pick: { n, set, text, edited }, sends }) => (
									<SuggestionRow
										key={`${set} ${n}`}
										n={n}
										text={text}
										sends={sends}
										isHis={edited}
										hasKeys={hasKeys}
										onPress={aimedMore(() => onKey({ n, isEdit: false }))}
										onEdit={aimedMore(() => onKey({ n, isEdit: true }))}
									/>
								))}
							</MoreAnswers>
						)}
					</ReturnsFocus>
				)}
				{over &&
					hasPrompt &&
					inBox &&
					terminal &&
					prompt.line &&
					createPortal(
						<PromptAnswer
							key={boxKey}
							{...inBox}
							line={prompt.line}
							terminal={terminal}
							room={action ? LINE_ROOM : 0}
						/>,
						over,
					)}
				{chatBox &&
					inBox &&
					createPortal(<ChatAnswer key={boxKey} {...inBox} />, chatBox)}
				{over &&
					place &&
					(miss || editing) &&
					!hasWords &&
					!more.isOpen &&
					createPortal(
						<div className={overTerminal}>
							{notice}
							{editing && (
								<ReturnsFocus key="field" onReturn={giveFocusBack}>
									<SuggestionEditor
										fieldRef={fieldRef}
										surfaceRef={surfaceRef}
										text={editing.text}
										canSend={!hasMessage}
										onChange={(text) => write(place, text)}
										onSend={(text) =>
											void press({
												n: editing.n,
												set: editing.set,
												text,
												edited: true,
											})
										}
										onClose={() => endEdit(place)}
									/>
								</ReturnsFocus>
							)}
						</div>,
						over,
					)}
			</div>
		</div>
	);
}
