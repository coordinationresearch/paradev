import { Trans, useLingui } from "@lingui/react/macro";
import type { OutboxEntry } from "@superset/chat/core";
import type { UserContent } from "@superset/chat/protocol";
import { sanitizePromptForPty } from "@superset/shared/agent-prompt-launch";
import { agentStatusFromEvent } from "@superset/shared/agent-status";
import { Button } from "@superset/ui/button";
import { toast } from "@superset/ui/sonner";
import { cn } from "@superset/ui/utils";
import { useQueryClient } from "@tanstack/react-query";
import type { TiptapEditorHTMLElement } from "@tiptap/core";
import type { FileUIPart } from "ai";
import {
	type CSSProperties,
	type RefObject,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import type { TerminalAgentBinding } from "renderer/hooks/host-service/useTerminalAgentBindings";
import { useWorkspaceHostUrl } from "renderer/hooks/host-service/useWorkspaceHostUrl";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { terminalRuntimeRegistry } from "renderer/lib/terminal/terminal-runtime-registry";
import type { OpenFile } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import {
	addToDraft,
	TerminalRichInput,
} from "../../../workspace/$workspaceId/hooks/usePaneRegistry/components/TerminalPane/components/TerminalRichInput";
import { useCanArchive } from "../../hooks/useCanArchive";
import { useHeight } from "../../hooks/useHeight";
import { notSentNotice, useSendFromChat } from "../../hooks/useSendFromChat";
import { useStageLag } from "../../hooks/useStageLag";
import { useTerminalChat } from "../../hooks/useTerminalChat";
import { useChatDraftsStore } from "../../utils/chatDrafts";
import { rememberClaudeStop, useClaudeStop } from "../../utils/claudeStops";
import { rememberStop, takeDropped } from "../../utils/codexStops";
import { askPlace, useFleetAsksStore } from "../../utils/fleetAsks";
import { moveWords } from "../../utils/moveWords";
import { noteUnsent } from "../../utils/noteUnsent";
import { takeSendTurn } from "../../utils/sendTurns";
import { sentFiles } from "../../utils/sentFiles";
import { chatEdgeStyle, SESSION_HEAD_HEIGHT } from "../../utils/sessionHead";
import { shownChat, shownContent } from "../../utils/shownChat";
import { hasStarted, NOT_REPORTED } from "../../utils/startingAgent";
import { stopClaude } from "../../utils/stopClaude";
import {
	givenUpAt,
	hasSaid,
	lastSaid,
	NEVER_WRITTEN_MS,
	newestSaid,
	type SentMessage,
	sentMessage,
	stillWaiting,
	withLaunch,
	withoutId,
	withoutOne,
	withoutSent,
	writtenAs,
} from "../../utils/terminalChat";
import { shownIn, terminalView } from "../../utils/terminalView";
import {
	FLEET_CHAT_WIDTH_CLASSNAME,
	FLEET_GLASS_CLASSNAME,
	RESTING_HEIGHT,
} from "../FleetChatBox";
import { FleetChatPills } from "../FleetChatPills";
import { useMessageQueue } from "../FleetLivePane/messageQueue";
import { useWaitingBox } from "../FleetLivePane/waitingBox";
import { FleetSessionHeadSlot, useHasSessionHead } from "../FleetSessionHead";
import { FleetChatBody } from "./components/FleetChatBody";
import { QueuedActions } from "./components/QueuedActions";
import { QueuedNote } from "./components/QueuedNote";
import { UnsentAnswer } from "./components/UnsentAnswer";
import { useBoxKeys } from "./hooks/useBoxKeys";
import { useChatPills } from "./hooks/useChatPills";
import { useLateMenu } from "./hooks/useLateMenu";
import { useLaunchPrompt } from "./hooks/useLaunchPrompt";
import { useMessageArrows } from "./hooks/useMessageArrows";
import { useQueuedMessage } from "./hooks/useQueuedMessage";
import { useSendFlight } from "./hooks/useSendFlight";
import { useStartWait } from "./hooks/useStartWait";
import { DRAFT_SLOT } from "./hooks/useThreadSlide";

const ESC = "\x1b";
const AGENT_NAMES = { claude: "Claude", codex: "Codex" };
/** By then the agent has said it stopped, or missed the first one. */
const INTERRUPT_AGAIN_MS = 3_000;
/** The longest Esc waits for a send that is still going, while the agent works on something else. */
const SEND_WAIT_MS = 2_000;
/** With nothing else to stop, Esc is for that send, which a slow link can hold up. */
const IDLE_SEND_WAIT_MS = 15_000;
/** Until then, nobody has put other words in the box that a send left empty. */
const JUST_SENT_MS = 30_000;

const notStopped = (error: unknown) => {
	console.error("[fleet] stopping the agent failed", error);
	return null;
};

/**
 * A terminal's agent as a chat, over the terminal, which keeps running and
 * keeps its size underneath. What the user writes here goes into that terminal.
 */
export function FleetChatView({
	hostId,
	workspaceId,
	terminalId,
	terminalInstanceId,
	agent,
	startedWith,
	worktreePath,
	isActive,
	isDropping,
	focusRef,
	onField,
	onCardSlot,
	onPillSlot,
	onDraftSlot,
	onOpenFile,
}: {
	/** Null until this window knows which Mac the workspace is on. */
	hostId: string | null;
	workspaceId: string;
	terminalId: string;
	terminalInstanceId: string;
	agent: TerminalAgentBinding & { agentId: "claude" | "codex" };
	/** The message an agent that hasn't reported yet was started with. */
	startedWith: string | null;
	worktreePath: string | undefined;
	isActive: boolean;
	/** The user holds a file over the chat. */
	isDropping: boolean;
	/** Puts the keyboard in the message box. */
	focusRef: RefObject<(() => void) | null>;
	/** The message field while the agent waits for a message, else null. */
	onField: (field: HTMLElement | null) => void;
	/** The place over the message box for what the session prepared to open. */
	onCardSlot: (slot: HTMLElement | null) => void;
	/** The place before the linked sessions for what isn't a card now. */
	onPillSlot: (slot: HTMLElement | null) => void;
	/** The place after the last message for the answers the user can send. */
	onDraftSlot: (slot: HTMLElement | null) => void;
	onOpenFile: OpenFile;
}) {
	const { t } = useLingui();
	const { lastEventAt, lastEventType } = agent;
	const status = agentStatusFromEvent(lastEventType);
	const isAsking = status === "permission";
	const isUnreported = lastEventType === NOT_REPORTED;
	const stopped = useClaudeStop(terminalId, lastEventAt);
	const isWorking = (status === "working" && !stopped) || isAsking;
	const { chat, snapshot, read, loadOlder, readNow } = useTerminalChat({
		workspaceId,
		terminalId,
		agent: {
			isWorking,
			isStopped: stopped !== undefined,
			lastEventAt: stopped?.at ?? lastEventAt,
			reportedAt: lastEventAt,
		},
	});

	const [sent, setSent] = useState<SentMessage[]>([]);
	const hasOlder = chat?.hasOlder ?? false;
	/** An older page can have the user's message. */
	const isUnsaid = useMemo(
		() => !hasOlder && !hasSaid(snapshot),
		[snapshot, hasOlder],
	);
	const { launchPrompt, isAskingHost } = useLaunchPrompt({
		workspaceId,
		terminalId,
		// One the user stopped is back in the user's box.
		isWaiting: isUnsaid && !stopped,
		known: startedWith,
	});
	const starts = useStartWait(
		hasStarted(lastEventType, launchPrompt !== null || isAskingHost),
	);
	const [seenLaunch, setSeenLaunch] = useState<string | null>(null);
	// Not in an effect: the chat would draw once with neither the wait nor the message.
	if (launchPrompt !== seenLaunch) {
		setSeenLaunch(launchPrompt);
		if (launchPrompt)
			setSent((messages) => withLaunch(messages, launchPrompt, Date.now()));
	}
	/** Out of the user's box, and not in the terminal yet. The file can't have these. */
	const [going, setGoing] = useState<
		{ id: string; text: string; files: UserContent[] }[]
	>([]);
	/** What waits for the agent's Mac to answer again. */
	const waiting = useWaitingBox({
		focus: () => focusRef.current?.(),
		addText: (text) => addToDraft(terminalId, text),
	});
	/** The last one the user sent, whose bubble stays if it has to wait. */
	const [handedOver, setHandedOver] = useState<{
		id: string;
		text: string;
	} | null>(null);
	const queued = useQueuedMessage(waiting?.message ?? null, {
		handedOver,
		sent,
		snapshot: chat?.snapshot,
		isWorking,
		onSent: (message) => {
			setHandedOver(null);
			setSent((messages) => [
				...withoutId(messages, message.id).slice(-19),
				message,
			]);
		},
	});
	const answer = useFleetAsksStore(({ landed }) => landed.get(terminalId));
	const file = chat?.file;
	/** Which message in the file each sent one became, so its bubble stays the same one. */
	const names = useRef(new Map<string, string>());
	const outbox = useMemo(
		() =>
			[
				...stillWaiting(
					answer ? [answer, ...sent] : sent,
					snapshot ?? undefined,
					{
						isWorking,
						now: Date.now(),
						had: new Set(names.current.values()),
					},
				),
				...going,
			]
				.filter(({ id }) => id !== queued?.id)
				.concat(
					queued &&
						!names.current.has(queued.id) &&
						!writtenAs(snapshot ?? undefined, queued)
						? [queued]
						: [],
				)
				.map(
					(message): OutboxEntry => ({
						commandId: message.id,
						clientId: message.id,
						content: [
							...shownContent(message.text),
							...("files" in message ? message.files : []),
						],
						state: "queued",
						attempts: 0,
						lastError: null,
					}),
				),
		[answer, sent, going, queued, snapshot, isWorking],
	);
	const place = hostId && askPlace(hostId, workspaceId, terminalId);
	const miss = useFleetAsksStore(({ missed }) =>
		place === null ? undefined : missed.get(place),
	);
	const isFinished = useCanArchive({ hostId, workspaceId, terminalId });
	const lastSentAt = [answer, ...sent].reduce<number | null>(
		(last, message) => (message ? Math.max(last ?? 0, message.sentAt) : last),
		null,
	);
	const isStageOld = useStageLag(lastSentAt, isFinished);
	const shown = useMemo(() => {
		if (!snapshot) return null;
		const named = new Set(names.current.values());
		for (const message of [answer, ...sent, queued]) {
			if (!message) continue;
			const written = writtenAs(snapshot, message);
			if (written && !names.current.has(written.id) && !named.has(message.id))
				names.current.set(written.id, message.id);
		}
		return shownChat(snapshot, names.current);
	}, [answer, sent, queued, snapshot]);
	useEffect(() => {
		if (isWorking || sent.length === 0) return;
		const next = Math.min(...sent.map(givenUpAt));
		const timer = setTimeout(
			() =>
				setSent((messages) =>
					messages.filter((message) => Date.now() < givenUpAt(message)),
				),
			Math.max(0, next - Date.now()) + 1,
		);
		return () => clearTimeout(timer);
	}, [sent, isWorking]);

	const showTerminal = useCallback(
		() => terminalView.showTerminal(shownIn(terminalInstanceId, terminalId)),
		[terminalInstanceId, terminalId],
	);
	const lastWords = lastSaid(snapshot ?? undefined, sent);
	const said = answer ? [answer.text, ...lastWords] : lastWords;
	const written = chat?.snapshot;
	/** What a stop reads after it waited for a send. */
	const live = useRef({
		isWorking,
		isAsking,
		isUnreported,
		lastEventAt,
		said,
		sent: answer ? [answer, ...sent] : sent,
		written,
	});
	useEffect(() => {
		live.current = {
			isWorking,
			isAsking,
			isUnreported,
			lastEventAt,
			said,
			sent: answer ? [answer, ...sent] : sent,
			written,
		};
	});
	/** Sent, and the agent hasn't reported anything since. */
	const justSent = useRef<{
		text: string;
		at: number;
		after: number;
		from: number;
	}>(null);
	const sendingSince = useRef(0);
	const giveBackDropped = useCallback(() => {
		for (const stop of takeDropped(terminalId, live.current.written)) {
			addToDraft(terminalId, stop.text);
			setSent((now) => withoutSent(now, stop.sentAt));
		}
	}, [terminalId]);
	useEffect(() => {
		if (written) giveBackDropped();
	}, [written, giveBackDropped]);
	const send = useSendFromChat({
		workspaceId,
		terminalId,
		terminalInstanceId,
		agent,
		said,
		isLeft: stopped?.isLeft ?? false,
		onShowTerminal: showTerminal,
	});
	const lastCommand = sent.findLast(({ text }) => text.startsWith("/"));
	useLateMenu({
		workspaceId,
		terminalId,
		agentId: agent.agentId,
		command: isWorking ? undefined : lastCommand?.id,
		onShowTerminal: showTerminal,
	});
	/** For a message that waited for its turn. */
	const sendNow = useRef(send);
	useEffect(() => {
		sendNow.current = send;
	});
	/** It goes in the terminal now, so the file can have it from here on. */
	const noteHandedOver = (id: string, full: string) => {
		const text = sanitizePromptForPty(full).trimEnd();
		const { isWorking, written } = live.current;
		const sentAt = Date.now();
		setHandedOver({ id, text });
		setGoing((messages) => messages.filter((message) => message.id !== id));
		setSent((before) => [
			...before.slice(-19),
			{
				...sentMessage(before, text, written, {
					isWorking,
					now: sentAt,
					had: new Set(names.current.values()),
				}),
				id,
			},
		]);
	};
	const noteSent = (id: string, text: string) => {
		const at = Date.now();
		justSent.current = {
			text,
			at,
			after: live.current.lastEventAt,
			from: sendingSince.current,
		};
		// It didn't have to wait, so one that waits with its words is another.
		setHandedOver((now) => (now?.id === id ? null : now));
		setSent((messages) =>
			messages.map((message) =>
				message.id === id ? { ...message, text, sentAt: at } : message,
			),
		);
	};

	const hostUrl = useWorkspaceHostUrl(workspaceId);
	const { agentId } = agent;
	useEffect(() => {
		void moveWords({
			hostUrl,
			workspaceId,
			terminalId,
			terminalInstanceId,
			agentId,
			isOpening: true,
		});
	}, [hostUrl, workspaceId, terminalId, terminalInstanceId, agentId]);
	/** As in the terminal. Two of them there open a menu, so none goes to a waiting agent. */
	const interruptedAt = useRef(0);
	const sending = useRef<Promise<unknown>>(Promise.resolve());
	const interrupt = async () => {
		let isSent = false;
		await Promise.race([
			sending.current.then(() => {
				isSent = true;
			}),
			new Promise((resolve) =>
				setTimeout(
					resolve,
					live.current.isWorking ? SEND_WAIT_MS : IDLE_SEND_WAIT_MS,
				),
			),
		]);
		const now = live.current;
		const started = justSent.current;
		const isStarting =
			started !== null &&
			started.after === now.lastEventAt &&
			Date.now() - started.at < NEVER_WRITTEN_MS;
		if (!hostUrl || now.isAsking || !(now.isWorking || isStarting)) return;
		if (Date.now() - interruptedAt.current < INTERRUPT_AGAIN_MS) return;
		const stopAt = Date.now();
		interruptedAt.current = stopAt;
		justSent.current = null;
		const client = getHostServiceClientByUrl(hostUrl);
		const target = { workspaceId, terminalId };
		const typed =
			useChatDraftsStore.getState().drafts[workspaceId]?.[terminalId];
		if (agent.agentId !== "claude" || typed?.trim()) {
			await client.terminal.writeInput
				.mutate({ ...target, data: ESC })
				.catch(notStopped);
			if (
				agent.agentId === "codex" &&
				started &&
				stopAt - started.at < NEVER_WRITTEN_MS
			) {
				rememberStop(terminalId, {
					text: started.text,
					from: started.from,
					sentAt: started.at,
					stopAt,
					stoppedAt: Date.now(),
				});
				giveBackDropped();
			}
			return;
		}
		const release = terminalRuntimeRegistry.holdKeys(
			terminalId,
			terminalInstanceId,
		);
		const result = await stopClaude({
			...target,
			client,
			messages: isStarting ? [...now.said, started.text] : now.said,
			last: async () => {
				const file = await readNow();
				const had = new Set(names.current.values());
				return file ? newestSaid(file, live.current.sent, had) : undefined;
			},
			isJustSent:
				isSent &&
				now.sent.some(
					({ sentAt, isLaunch }) => !isLaunch && stopAt - sentAt < JUST_SENT_MS,
				),
			lastEventAt: () => live.current.lastEventAt,
		})
			.catch(notStopped)
			.finally(() => release(true));
		if (!result) return;
		const { words, isLeft, after } = result;
		rememberClaudeStop(terminalId, { after, at: Date.now(), isLeft });
		if (words !== null) {
			addToDraft(terminalId, words);
			setSent((now) => withoutOne(now, words));
			const { landed, forgetLanded } = useFleetAsksStore.getState();
			const last = landed.get(terminalId);
			if (last?.text === words) forgetLanded(terminalId, last);
		}
		if (isLeft) {
			toast(
				t({ message: "Your message may be in the terminal's box, not sent." }),
				{
					action: {
						label: t({ message: "Open Terminal" }),
						onClick: showTerminal,
					},
				},
			);
		}
	};
	const stopping = useRef<Promise<void>>(Promise.resolve());
	const stop = () => {
		const earlier = stopping.current;
		stopping.current = Promise.all([earlier, interrupt()]).then(() => {});
	};
	const sendAfterStop = async (id: string, text: string) => {
		const startedAt = performance.now();
		await stopping.current;
		if (!(await starts()) && live.current.isUnreported) {
			noteUnsent("starting", startedAt);
			toast.error(t({ message: "Not sent" }), {
				id: notSentNotice(terminalId),
				description: t({ message: "The agent hasn't started yet." }),
				action: {
					label: t({ message: "Open Terminal" }),
					onClick: showTerminal,
				},
			});
			throw new Error("not sent: the agent hasn't started");
		}
		sendingSince.current = Date.now();
		justSent.current = null;
		noteHandedOver(id, text);
		const taken = sendNow.current(text).then(
			(words) => {
				if (words !== null) noteSent(id, words);
				else setSent((messages) => withoutId(messages, id));
			},
			(error) => {
				setSent((messages) => withoutId(messages, id));
				throw error;
			},
		);
		sending.current = taken.catch(() => {});
		await taken;
	};

	const [boxHeight, setBoxHeight] = useState(0);
	const [isAtEnd, setIsAtEnd] = useState(true);
	const [isDrawn, setIsDrawn] = useState(false);
	useEffect(() => {
		const frame = requestAnimationFrame(() => setIsDrawn(true));
		return () => cancelAnimationFrame(frame);
	}, []);
	const [askingRef, askingHeight] = useHeight();
	const [cardRef, cardHeight] = useHeight();
	const [rowRef, rowHeight] = useHeight();
	const cardSlotRef = useCallback(
		(slot: HTMLElement | null) => {
			cardRef(slot);
			onCardSlot(slot);
		},
		[cardRef, onCardSlot],
	);
	const [roomRef, viewHeight] = useHeight();
	const askingRoom = askingHeight > 0 ? askingHeight + 8 : 0;
	const cardRoom = cardHeight > 0 ? cardHeight + 8 : 0;
	/** For the way back to an item, the agents and the linked sessions. */
	const rowRoom = rowHeight > 0 ? rowHeight + 8 : 0;
	/** What is over the message box. */
	const overRoom = askingRoom + cardRoom + rowRoom;
	/** Without the suggestion strip's line, which takes its part in the styles. */
	const hasHead = useHasSessionHead(terminalInstanceId);
	const headRoom = hasHead ? SESSION_HEAD_HEIGHT : 0;
	const mostRoom = viewHeight - 8 - overRoom - headRoom;
	const boxRoom = `max(${RESTING_HEIGHT}px, ${mostRoom}px - var(--strip-room))`;
	const boxNow = `min(${boxHeight}px, ${boxRoom})`;
	const rootRef = useRef<HTMLDivElement | null>(null);
	const skyRef = useRef<HTMLDivElement | null>(null);
	const { press, leave } = useSendFlight(
		rootRef,
		skyRef,
		outbox.map(({ clientId }) => clientId),
	);
	const queryClient = useQueryClient();
	const startSend = (typed: string, attached: readonly FileUIPart[]) => {
		const id = `sent-${crypto.randomUUID()}`;
		const text = sanitizePromptForPty(typed).trim();
		const files = sentFiles(queryClient, id, attached);
		const turn = takeSendTurn(terminalId);
		if (text) leave(id);
		if (text || attached.length > 0) {
			setGoing((messages) => [...messages, { id, text, files: files.parts }]);
			setBoxHeight(RESTING_HEIGHT);
		}
		return {
			send: async (full: string) => {
				if (worktreePath)
					await files.arrive(full, { workspaceId, worktreePath });
				await turn.comes;
				await sendAfterStop(id, full);
			},
			end: () => {
				setGoing((messages) => messages.filter((message) => message.id !== id));
				files.forget();
				turn.end();
			},
		};
	};
	useEffect(
		() =>
			useFleetAsksStore.subscribe(({ landed }, before) => {
				const answered = landed.get(terminalId);
				if (!answered || answered === before.landed.get(terminalId)) return;
				// A Draft is already where its message goes.
				if (rootRef.current?.querySelector("[data-fleet-draft]")) return;
				press();
				leave(answered.id);
			}),
		[terminalId, press, leave],
	);
	const focusBox = useCallback(() => {
		const box = rootRef.current?.querySelector<TiptapEditorHTMLElement>(
			"form [contenteditable='true']",
		);
		// The editor puts the cursor back where it was in the text.
		if (box?.editor) box.editor.view.focus();
		else box?.focus();
		return box ?? null;
	}, []);
	const pillRefs = useChatPills(workspaceId, isActive, focusBox);
	useEffect(() => {
		focusRef.current = focusBox;
		return () => {
			focusRef.current = null;
		};
	}, [focusRef, focusBox]);
	const keepKeysInBox = useBoxKeys(
		rootRef,
		{ isActive, isWaiting: !isWorking },
		focusBox,
	);

	const { transcriptRef, onKeyDown, leaveMessages } = useMessageArrows(
		terminalId,
		focusBox,
	);

	const title = AGENT_NAMES[agent.agentId];
	const queue = useMessageQueue();
	const awayMac = queue?.isOpen ? queue.hostName : null;
	const isUnused = read === "empty" && !isWorking && outbox.length === 0;

	const [field, setField] = useState<HTMLElement | null>(null);
	useLayoutEffect(() => {
		onField(isWorking ? null : field);
		return () => onField(null);
	}, [onField, field, isWorking]);

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: it only gives the box its keyboard back, and takes the arrows that leave the box
		<div
			ref={rootRef}
			data-theme-surface="chat"
			className={cn(
				"absolute inset-0 z-10 flex flex-col bg-[var(--fleet-inner-ground)]",
				// What is there when the chat opens doesn't move it.
				isDrawn && "chat-under-cards",
			)}
			style={
				{
					...chatEdgeStyle(hasHead),
					"--chat-links": `${rowRoom}px`,
					"--chat-room": boxRoom,
					"--chat-over": `calc(${askingRoom}px + var(--card-glide))`,
					"--chat-box": `calc(${boxNow} + var(--chat-over) + var(--strip-glide))`,
					"--card-glide": `${cardRoom + rowRoom}px`,
					"--card-room": `calc(${viewHeight - 16 - askingRoom - rowRoom - headRoom - RESTING_HEIGHT}px - var(--strip-room))`,
				} as CSSProperties
			}
			onSubmitCapture={press}
			onClick={keepKeysInBox}
			onKeyDown={onKeyDown}
		>
			<FleetChatBody
				terminalId={terminalId}
				file={file}
				snapshot={shown}
				outbox={outbox}
				heldBack={
					queued && {
						id: queued.id,
						actions: waiting && (
							<QueuedActions
								box={waiting}
								onEdit={async () => {
									const words = await waiting.takeBack();
									if (words === null) return;
									addToDraft(terminalId, words);
									focusBox();
								}}
							/>
						),
					}
				}
				end={
					<>
						{waiting && queued && <QueuedNote box={waiting} />}
						{place &&
							miss &&
							// What the user sends now takes its place.
							(miss.uncertain || outbox.length === 0) && (
								<UnsentAnswer
									miss={miss}
									agentName={title}
									onRemove={() => useFleetAsksStore.getState().dismiss(place)}
								/>
							)}
						<div ref={onDraftSlot} {...{ [DRAFT_SLOT]: "" }} />
					</>
				}
				read={read === "empty" && isAskingHost ? "loading" : read}
				isWorking={isWorking}
				hasOlder={hasOlder}
				onLoadOlder={loadOlder}
				isActive={isActive}
				onCloseFind={() => focusRef.current?.()}
				onShowTerminal={showTerminal}
				workspaceId={workspaceId}
				worktreePath={worktreePath}
				onOpenFile={onOpenFile}
				onAtEnd={setIsAtEnd}
				onLeaveMessages={leaveMessages}
				transcriptRef={transcriptRef}
			/>
			<FleetSessionHeadSlot paneId={terminalInstanceId} />
			{/* Over the chat. It rises when the suggestion strip has a line at the pane's bottom. */}
			<div
				className="pointer-events-none absolute inset-x-0 top-2 flex flex-col justify-end gap-2 px-3 *:pointer-events-auto"
				style={{
					// A tall box has less room to glide in, and never leaves the pane.
					bottom: `max(0px, min(var(--strip-glide), ${mostRoom}px - ${boxNow}))`,
				}}
			>
				{isAsking && (
					<div
						ref={askingRef}
						className={cn(
							"flex w-full shrink-0 items-center gap-3 rounded-chat px-3 py-2 text-xs",
							FLEET_CHAT_WIDTH_CLASSNAME,
							FLEET_GLASS_CLASSNAME,
						)}
					>
						<span className="min-w-0 flex-1">
							<Trans>
								The agent is asking something. Answer it in the terminal.
							</Trans>
						</span>
						<Button
							size="sm"
							variant="secondary"
							className="bg-foreground/15 hover:bg-foreground/20"
							onClick={showTerminal}
						>
							<Trans>Open Terminal</Trans>
						</Button>
					</div>
				)}
				<div
					ref={cardSlotRef}
					className={cn(
						"@container/cards isolate w-full shrink-0 empty:hidden",
						FLEET_CHAT_WIDTH_CLASSNAME,
					)}
				/>
				<FleetChatPills
					rowRef={rowRef}
					itemRef={onPillSlot}
					{...pillRefs}
					workspaceId={workspaceId}
					isActive={isActive}
					onMarkClosed={() => {
						if (isActive) focusBox();
					}}
				/>
				<div
					className={cn(
						"shrink-0",
						// The gray over a gone Mac's session ends above it.
						(awayMac || waiting) && "[anchor-name:--fleet-message-box]",
					)}
				>
					<TerminalRichInput
						workspaceId={workspaceId}
						terminalId={terminalId}
						terminalInstanceId={terminalInstanceId}
						isOpen
						onClose={stop}
						chat={{
							agentId: agent.agentId,
							agentSessionId: agent.agentSessionId,
							said,
							isLeft: stopped?.isLeft ?? false,
							isWorking,
							isAsking,
							// It says itself when it wasn't sent.
							onCompact: () => void send("/compact").catch(() => {}),
							onShowTerminal: showTerminal,
							isActive,
							isAtEnd,
							isDropping,
							placeholder: isDropping
								? t({ message: "Drop to attach" })
								: awayMac
									? t({
											message: `Write now, and it sends when ${awayMac} is back`,
										})
									: isUnused
										? t({ message: `Message ${title}` })
										: t({ message: "Reply" }),
							startSend,
							onOpenHeight: setBoxHeight,
							onField: setField,
							canArchive:
								isFinished && !isStageOld && !isWorking && outbox.length === 0,
						}}
					/>
				</div>
			</div>
			<div
				ref={skyRef}
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 overflow-hidden"
			/>
			<div ref={roomRef} className="-z-10 absolute inset-0" />
		</div>
	);
}
