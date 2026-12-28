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
	useState,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { electronTrpc } from "renderer/lib/electron-trpc";
import {
	inputKind,
	onTerminalInput,
} from "renderer/lib/terminal/terminal-typed-keys";
import { useAim } from "../../hooks/useAim";
import { useOpenList } from "../../hooks/useOpenList";
import type { TypeAnswer } from "../../hooks/useTypeAnswer";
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
import { useWaitingMessagesStore } from "../../utils/waitingMessages";
import { FleetOpenRow } from "../FleetOpenRow";
import { ReturnsFocus } from "../ReturnsFocus";
import { MissedAnswer } from "./components/MissedAnswer";
import { MoreAnswers } from "./components/MoreAnswers";
import { focusAtEnd, SuggestionEditor } from "./components/SuggestionEditor";
import { SuggestionRow } from "./components/SuggestionRow";
import { useMoreAnswers } from "./hooks/useMoreAnswers";
import { useSteadySuggestions } from "./hooks/useSteadySuggestions";
import { useStripAction } from "./hooks/useStripAction";
import { type StripKey, useStripKeys } from "./hooks/useStripKeys";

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

/** A tab or workspace the user left keeps its terminal in an inert box. */
function isOffScreen(terminal: Terminal | null): boolean {
	const element = terminal?.element;
	if (!element) return false;
	return !element.isConnected || element.closest("[inert]") !== null;
}

/** Opaque, since the terminal's text is behind it. An outline takes no room, so the keys line up with the line's, and the ring hides that text at the corners. */
const OVER_TERMINAL =
	"absolute inset-x-0 z-10 overflow-y-auto rounded-md bg-popover ring-2 ring-background outline -outline-offset-1 outline-border";

/** A part of the line. It's as wide as its words, and opaque like what opens over it. */
export const PILL =
	"pointer-events-auto min-w-0 rounded-md bg-popover outline -outline-offset-1 outline-border";

/**
 * One line over a terminal's bottom right corner: what its session prepared to
 * open, then the agent's recommendation, each one key from done. It takes no
 * room, so the terminal never moves or changes size as they come and go, and
 * nothing is left blank for it. Agents keep their status at the left there. In
 * a narrow pane the line drops words before it covers more of that. Up to three
 * answers Fleet suggests open over the terminal while the user holds ⌥, points at
 * their count or clicks it. An answer the user edits and one that wasn't sent show
 * over it too.
 *
 * A press takes the answers away at once, and they come back only when the
 * answer didn't surely go. The terminal's Mac types it when it's sure that the
 * agent still waits on this question. Otherwise the launcher sends it, after
 * its own check of the screen. Nothing goes to the terminal without a press. A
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
}) {
	const place = hostId && askPlace(hostId, workspaceId, terminalId);
	const hasMessage = useWaitingMessagesStore(
		({ messages }) => messages[terminalId] !== undefined,
	);
	const ask = useFleetAsksStore((state) =>
		hasMessage ? null : shownAsk(state, place),
	);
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
	const send = async (ask: FleetQuestion, pick: FleetPick) =>
		(await typeAnswer(ask, pick)) ?? (await askLauncher(ask, pick));
	const press = async (pick: FleetPick) => {
		if (useWaitingMessagesStore.getState().messages[terminalId]) return;
		const { startSend, endSend } = useFleetAsksStore.getState();
		const offered = ask && !editing ? [TAKE, ...rows.map((r) => r.pick.n)] : [];
		const pressed = place && startSend(place, pick, offered);
		if (!pressed) return;
		// An answer that isn't sent says so where the list is.
		if (isListOpen) list.setOpen(false);
		const result = await send(pressed, pick).catch(() => sendResult(undefined));
		endSend(pressed, result);
		if (result.isSent || !isOffScreen(terminal)) return;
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
	// The field the user types in is where the list would open, so the row has the next item alone.
	const list =
		action && editing
			? { ...openList, items: [action], isOpen: false }
			: openList;
	const isListOpen = list.isOpen && action !== null;
	const question = ask && `${ask.ask}\n${ask.recommendation}`;
	const more = useMoreAnswers({
		answers:
			!ask || editing || isListOpen || rows.length === 0
				? null
				: `${ask.key}\n${question}\n${suggestions?.set}`,
		surfaceRef,
	});

	/** Whether the key was meant for the strip. */
	const onKey = ({ n, isEdit }: StripKey): boolean => {
		const state = useFleetAsksStore.getState();
		if (!place || state.editing.has(place)) return false;
		const sending = state.sending.get(place);
		// The user may press again before the user sees that the strip has gone.
		if (sending) return sending.offered.includes(n);
		if (!ask || !shownAsk(state, place)) return false;
		if (n === TAKE) {
			void press({ n, set: null, text: ask.recommendation, edited: false });
			return true;
		}
		const row = rows.find(({ pick }) => pick.n === n);
		if (!row) return false;
		// The user can't see that answer yet, so its key sends nothing and types nothing.
		if (isListOpen) return true;
		if (!more.isOpen) {
			more.openByKey();
			return true;
		}
		if (isEdit || !row.sends) open(row);
		else void press(row.pick);
		return true;
	};
	useStripKeys(surfaceRef, (key) => {
		const { drafts } = useFleetAsksStore.getState();
		return place !== null && !drafts.has(place) && onKey(key);
	});

	useEffect(() => {
		if (!terminal || !place) return;
		const input = onTerminalInput(terminal, (data, isTyped) => {
			// On a full screen the wheel sends arrows, as if the user had typed them.
			if (window.event?.type === "wheel") return;
			if (inputKind(data, isTyped) !== "keys") return;
			useFleetAsksStore.getState().typed(place, data);
			useChatDraftsStore.getState().typed(workspaceId, terminalId, data);
		});
		return () => input.dispose();
	}, [terminal, place, workspaceId, terminalId]);

	const answersDrawn = editing
		? null
		: `${question}\n${suggestions?.set}\n${miss !== undefined}`;
	const drawn = `${drawnRow(action, list)}\n${answersDrawn}`;
	const isAimed = useAim(drawn);
	const isMoreAimed = useAim(`${drawn}\n${more.isOpen}`);
	const aimed =
		(press: () => void, isMeant = isAimed) =>
		(event: MouseEvent) => {
			if (isMeant(event)) press();
		};

	// What is taller than the line is drawn over the terminal, in the box that clips it.
	const [over, setOver] = useState<HTMLElement | null>(null);
	useLayoutEffect(() => {
		setOver(surfaceRef.current?.parentElement ?? null);
	}, [surfaceRef]);

	const { dismiss, endEdit, write } = useFleetAsksStore.getState();
	const focusTerminal = () => terminal?.focus();
	const notice = place && miss && (
		<ReturnsFocus onReturn={focusTerminal}>
			<MissedAnswer
				miss={miss}
				isOffered={isOffered}
				onDismiss={() => dismiss(place)}
			/>
		</ReturnsFocus>
	);
	const hasAnswer = ask !== null && !editing;
	const overTerminal = cn(
		OVER_TERMINAL,
		action || hasAnswer
			? "bottom-8 max-h-[min(80%,calc(100%-2rem))]"
			: "bottom-0 max-h-[80%]",
	);
	return (
		<div data-fleet-strip="" className="relative z-10 h-0 shrink-0">
			<div className="@container/strip pointer-events-none absolute inset-x-0 bottom-0 flex justify-end gap-1">
				{(isListOpen || more.isOpen || (editing && action)) && (
					// Half a row of the terminal would show under what is open.
					<div className="-top-1 -z-10 absolute inset-x-0 bottom-0 bg-background" />
				)}
				{action && (
					<FleetOpenRow
						key={openPlace}
						className={cn(
							PILL,
							hasAnswer
								? "@min-[70rem]/strip:max-w-[35%] shrink-0"
								: "@min-[60rem]/strip:max-w-[50%] max-w-[70%]",
						)}
						isBesideAnswer={hasAnswer}
						action={action}
						list={list}
						isAimed={isAimed}
						isTerminal={(target) =>
							surfaceRef.current?.contains(target) ?? false
						}
						onReturnFocus={focusTerminal}
					/>
				)}
				{ask && hasAnswer && (
					<ReturnsFocus
						// A click that began on another question isn't for this one.
						key={question}
						className={cn(
							PILL,
							"@min-[30rem]/strip:max-w-[50%] @min-[60rem]/strip:max-w-[45%] flex max-w-[75%] h-7 overflow-hidden",
						)}
						onReturn={focusTerminal}
					>
						<SuggestionRow
							n={TAKE}
							text={ask.recommendation}
							hasKeys={hasKeys}
							onPress={aimed(() => onKey({ n: TAKE, isEdit: false }))}
						/>
						{rows.length > 0 && !isListOpen && (
							<MoreAnswers
								count={rows.length}
								hasKeys={hasKeys}
								more={more}
								over={over}
								className={overTerminal}
							>
								{notice}
								{rows.map(({ pick: { n, set, text, edited }, sends }) => (
									<SuggestionRow
										key={`${set} ${n}`}
										n={n}
										text={text}
										sends={sends}
										isHis={edited}
										hasKeys={hasKeys}
										onPress={aimed(
											() => onKey({ n, isEdit: false }),
											isMoreAimed,
										)}
										onEdit={aimed(
											() => onKey({ n, isEdit: true }),
											isMoreAimed,
										)}
									/>
								))}
							</MoreAnswers>
						)}
					</ReturnsFocus>
				)}
				{over &&
					place &&
					(miss || editing) &&
					!more.isOpen &&
					createPortal(
						<div className={overTerminal}>
							{notice}
							{editing && (
								<ReturnsFocus key="field" onReturn={focusTerminal}>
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
