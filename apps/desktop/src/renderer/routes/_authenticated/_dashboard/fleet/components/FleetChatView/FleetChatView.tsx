import { Trans, useLingui } from "@lingui/react/macro";
import type { OutboxEntry } from "@superset/chat/core";
import { agentStatusFromEvent } from "@superset/shared/agent-status";
import { Button } from "@superset/ui/button";
import { toast } from "@superset/ui/sonner";
import {
	type DragEvent,
	type RefObject,
	useCallback,
	useEffect,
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
import { useSendFromChat } from "../../hooks/useSendFromChat";
import { useTerminalChat } from "../../hooks/useTerminalChat";
import { useChatDraftsStore } from "../../utils/chatDrafts";
import { rememberClaudeStop, useClaudeStop } from "../../utils/claudeStops";
import { rememberStop, takeDropped } from "../../utils/codexStops";
import { stopClaude } from "../../utils/stopClaude";
import {
	lastSaid,
	NEVER_WRITTEN_MS,
	type SentMessage,
	sentMessage,
	stillWaiting,
	withoutOne,
	withoutSent,
} from "../../utils/terminalChat";
import { shownIn, terminalView } from "../../utils/terminalView";
import { FleetChatTranscript } from "./components/FleetChatTranscript";

const ESC = "\x1b";
/** By then the agent has said it stopped, or missed the first one. */
const INTERRUPT_AGAIN_MS = 3_000;
/** The longest Esc waits for a send that is still going. */
const SEND_WAIT_MS = 2_000;

const notStopped = (error: unknown) => {
	console.error("[fleet] stopping the agent failed", error);
	return null;
};

/**
 * A terminal's agent as a chat, over the terminal, which keeps running and
 * keeps its size underneath. What the user writes here goes into that terminal.
 */
export function FleetChatView({
	workspaceId,
	terminalId,
	terminalInstanceId,
	agent,
	worktreePath,
	isActive,
	focusRef,
	onOpenFile,
}: {
	workspaceId: string;
	terminalId: string;
	terminalInstanceId: string;
	agent: TerminalAgentBinding & { agentId: "claude" | "codex" };
	worktreePath: string | undefined;
	isActive: boolean;
	/** Puts the keyboard in the message box. */
	focusRef: RefObject<(() => void) | null>;
	onOpenFile: OpenFile;
}) {
	const { t } = useLingui();
	const { lastEventAt, lastEventType } = agent;
	const status = agentStatusFromEvent(lastEventType);
	const isAsking = status === "permission";
	const stopped = useClaudeStop(terminalId, lastEventAt);
	const isWorking = (status === "working" && !stopped) || isAsking;
	const { chat, snapshot, read, loadOlder } = useTerminalChat({
		workspaceId,
		terminalId,
		agent: {
			isWorking,
			isStopped: stopped !== undefined,
			lastEventAt: stopped?.at ?? lastEventAt,
		},
	});

	const [sent, setSent] = useState<SentMessage[]>([]);
	const file = chat?.file;
	const outbox = useMemo(
		() =>
			stillWaiting(sent, snapshot ?? undefined, {
				isWorking,
				now: Date.now(),
			}).map(
				({ id, text }): OutboxEntry => ({
					commandId: id,
					clientId: id,
					content: [{ type: "text", text }],
					state: "queued",
					attempts: 0,
					lastError: null,
				}),
			),
		[sent, snapshot, isWorking],
	);
	useEffect(() => {
		if (isWorking || sent.length === 0) return;
		const oldest = Math.min(...sent.map(({ sentAt }) => sentAt));
		const timer = setTimeout(
			() =>
				setSent((messages) =>
					messages.filter(
						({ sentAt }) => Date.now() - sentAt < NEVER_WRITTEN_MS,
					),
				),
			Math.max(0, oldest + NEVER_WRITTEN_MS - Date.now()) + 1,
		);
		return () => clearTimeout(timer);
	}, [sent, isWorking]);

	const showTerminal = useCallback(
		() => terminalView.showTerminal(shownIn(terminalInstanceId, terminalId)),
		[terminalInstanceId, terminalId],
	);
	const said = lastSaid(snapshot ?? undefined, sent);
	const written = chat?.snapshot;
	/** What a stop reads after it waited for a send. */
	const live = useRef({ isWorking, isAsking, lastEventAt, said, written });
	useEffect(() => {
		live.current = { isWorking, isAsking, lastEventAt, said, written };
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
		onSent: (text) => {
			const at = Date.now();
			justSent.current = {
				text,
				at,
				after: live.current.lastEventAt,
				from: sendingSince.current,
			};
			setSent((before) => {
				const agent = { isWorking, now: at };
				const message = sentMessage(before, text, snapshot ?? undefined, agent);
				return [...before.slice(-19), message];
			});
		},
	});

	const hostUrl = useWorkspaceHostUrl(workspaceId);
	/** As in the terminal. Two of them there open a menu, so none goes to a waiting agent. */
	const interruptedAt = useRef(0);
	const sending = useRef<Promise<unknown>>(Promise.resolve());
	const interrupt = async () => {
		await Promise.race([
			sending.current,
			new Promise((resolve) => setTimeout(resolve, SEND_WAIT_MS)),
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
	const sendAfterStop = async (text: string) => {
		await stopping.current;
		sendingSince.current = Date.now();
		justSent.current = null;
		const going = send(text);
		sending.current = going.catch(() => {});
		await going;
	};

	const rootRef = useRef<HTMLDivElement | null>(null);
	useEffect(() => {
		focusRef.current = () =>
			rootRef.current
				?.querySelector<HTMLElement>("form [contenteditable='true']")
				?.focus();
		return () => {
			focusRef.current = null;
		};
	}, [focusRef]);

	/** A file dropped anywhere here goes in the message, not in the terminal. */
	const onDrop = (event: DragEvent) => {
		event.preventDefault();
		event.stopPropagation();
		const form = rootRef.current?.querySelector("form");
		if (!form || form.contains(event.target as Node)) return;
		const { dataTransfer } = event;
		form.dispatchEvent(new window.DragEvent("drop", { dataTransfer }));
	};
	const onDrag = (event: DragEvent) => {
		event.preventDefault();
		event.stopPropagation();
	};

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: it only catches dropped files
		<div
			ref={rootRef}
			data-theme-surface="chat"
			className="absolute inset-0 z-10 flex flex-col bg-background"
			onDragEnter={onDrag}
			onDragOver={onDrag}
			onDragLeave={onDrag}
			onDrop={onDrop}
		>
			{snapshot && file ? (
				<FleetChatTranscript
					// Another file is another chat, read from its own end.
					key={file}
					chatId={`${terminalId}:${file}`}
					snapshot={snapshot}
					outbox={outbox}
					hasOlder={chat.hasOlder}
					onLoadOlder={loadOlder}
					isActive={isActive}
					onCloseFind={() => focusRef.current?.()}
					workspaceId={workspaceId}
					worktreePath={worktreePath}
					onOpenFile={onOpenFile}
				/>
			) : (
				<div className="flex min-h-0 flex-1 items-center justify-center p-4 text-center text-muted-foreground text-xs">
					{read === "empty" && <Trans>No messages yet</Trans>}
					{read === "too-old" && (
						<Trans>Update Paradev on this session's Mac to see its chat.</Trans>
					)}
					{read === "failed" && (
						<Trans>Couldn't read this session. Trying again.</Trans>
					)}
				</div>
			)}
			{isAsking && (
				<div className="mx-auto flex w-full max-w-[680px] shrink-0 items-center gap-3 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs">
					<span className="min-w-0 flex-1">
						<Trans>
							The agent is asking something. Answer it in the terminal.
						</Trans>
					</span>
					<Button size="sm" variant="secondary" onClick={showTerminal}>
						<Trans>Open Terminal</Trans>
					</Button>
				</div>
			)}
			<TerminalRichInput
				workspaceId={workspaceId}
				terminalId={terminalId}
				terminalInstanceId={terminalInstanceId}
				isOpen
				onClose={stop}
				chat={{ agentId: agent.agentId, isActive, send: sendAfterStop }}
			/>
		</div>
	);
}
