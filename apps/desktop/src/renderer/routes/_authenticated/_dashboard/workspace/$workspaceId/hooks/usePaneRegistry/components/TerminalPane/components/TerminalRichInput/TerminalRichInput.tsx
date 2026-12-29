import { Trans, useLingui } from "@lingui/react/macro";
import {
	PromptInput,
	PromptInputAttachment,
	PromptInputAttachments,
	PromptInputFooter,
	type PromptInputMessage,
	PromptInputProvider,
	PromptInputSubmit,
	usePromptInputController,
} from "@superset/ui/ai-elements/prompt-input";
import { toast } from "@superset/ui/sonner";
import { cn } from "@superset/ui/utils";
import { workspaceTrpc } from "@superset/workspace-client";
import type { FileUIPart } from "ai";
import { ArrowUpIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSendToTerminalAgent } from "renderer/hooks/host-service/useSendToTerminalAgent";
import { usePluginMentionOptions } from "renderer/hooks/usePluginMentionOptions";
import { useHotkeyDisplay } from "renderer/hotkeys";
import { track } from "renderer/lib/analytics";
import { terminalRuntimeRegistry } from "renderer/lib/terminal/terminal-runtime-registry";
import {
	FLEET_CHAT_EDITOR_CLASSNAME,
	FLEET_CHAT_FORM_CLASSNAME,
	FleetChatBox,
	FleetChatRow,
} from "../../../../../../../../fleet/components/FleetChatBox";
import { useSendAttachments } from "../../../../hooks/useSendAttachments";
import { AttachmentLimitError } from "../../../../utils/sendAttachmentsToWorkspace";
import { TerminalPaneIcon } from "../TerminalPaneIcon";
import { TiptapPromptEditor } from "./components/TiptapPromptEditor";
import { prepareTerminalSubmission } from "./prepareTerminalSubmission";
import { draftOf, sendingDraft } from "./terminalDrafts";

/**
 * The composer holds attachments as FileUIParts whose url is a data URL by the
 * time onSubmit runs; the uploader wants the bytes back as Files.
 */
async function toFiles(parts: readonly FileUIPart[]): Promise<File[]> {
	return Promise.all(
		parts.map(async (part, index) => {
			const blob = await (await fetch(part.url)).blob();
			return new File([blob], part.filename ?? `attachment_${index + 1}`, {
				type: part.mediaType || blob.type,
			});
		}),
	);
}

interface TerminalRichInputProps {
	workspaceId: string;
	terminalId: string;
	terminalInstanceId: string;
	isOpen: boolean;
	onClose: () => void;
	/** Fleet: the chat view's own box. It sends its own way, and takes the keyboard only in the active pane. */
	chat?: {
		agentId: "claude" | "codex";
		isActive: boolean;
		send: (text: string) => Promise<void>;
		onOpenHeight: (height: number) => void;
		/** Gets the box around the field the user types in, where an answer to the user's agent's question can be drawn. */
		onField: (field: HTMLElement | null) => void;
	};
}

/**
 * Warp-style rich input overlay for a terminal pane. Reuses the chat
 * composer stack (PromptInput + TiptapPromptEditor) so the overlay looks and
 * behaves like the workspace chat input — multiline editing, @file mentions —
 * but submits into the running agent's PTY instead of a chat session, through
 * the host's framed send so a multiline prompt stays one literal block.
 *
 * Submission reads terminalId from props at submit time (via PromptInput's
 * onSubmit), so pane reuse across tab switches — where the same mounted pane
 * is re-pointed at a different terminal — always targets the pane's current
 * terminal.
 */
export function TerminalRichInput(props: TerminalRichInputProps) {
	const [opened, setOpened] = useState(props.isOpen);
	if (props.isOpen && !opened) setOpened(true);
	if (!opened) return null;
	const { textStore, attachmentsStore } = draftOf(props.terminalId);
	// Keyed by terminalId: composer state (draft, mention popover, undo
	// history) is scoped to one terminal and rebuilt from the draft map when
	// the pane switches terminals. The provider stays mounted while the
	// overlay toggles so a draft also survives close/reopen.
	return (
		<PromptInputProvider
			key={props.terminalId}
			textStore={textStore}
			attachmentsStore={attachmentsStore}
		>
			<TerminalRichInputInner {...props} />
		</PromptInputProvider>
	);
}

function TerminalRichInputInner({
	workspaceId,
	terminalId,
	terminalInstanceId,
	isOpen,
	onClose,
	chat,
}: TerminalRichInputProps) {
	const { t } = useLingui();
	const controller = usePromptInputController();
	const hotkeyText = useHotkeyDisplay("TOGGLE_TERMINAL_RICH_INPUT").text;
	const { send: sendToTerminalAgent } = useSendToTerminalAgent();
	const pluginMentions = usePluginMentionOptions();
	const [isMenuOpen, setIsMenuOpen] = useState(false);
	const placeholder = t({ message: "Ask to make changes" });

	// Deduped with the page-level workspace.get query; provides the cwd the
	// mention popover uses to shorten paths.
	const { data: workspaceStatus } = workspaceTrpc.workspace.get.useQuery(
		{ id: workspaceId },
		{ refetchOnWindowFocus: false },
	);
	const cwd = workspaceStatus?.worktreePath ?? "";

	const { data: agentCommands } =
		workspaceTrpc.agentTooling.listSlashCommands.useQuery(
			{ workspaceId, agent: chat?.agentId ?? "" },
			{ enabled: Boolean(chat), staleTime: 60_000, retry: false },
		);
	const slashCommands = useMemo(
		() => (agentCommands ?? []).filter(({ trigger }) => trigger === "/"),
		[agentCommands],
	);

	const trpcUtils = workspaceTrpc.useUtils();
	const searchFiles = useCallback(
		async (query: string) => {
			const { matches } = await trpcUtils.filesystem.searchFiles.fetch({
				workspaceId,
				query,
				includeHidden: false,
				limit: 20,
			});
			return matches.map((m) => ({
				id: m.absolutePath,
				name: m.name,
				relativePath: m.relativePath,
			}));
		},
		[trpcUtils, workspaceId],
	);

	const sendAttachments = useSendAttachments(workspaceId);

	const submit = useCallback(
		async (message: PromptInputMessage) => {
			// Write attachments into the worktree first: the prompt references
			// them by path, so it must not reach the PTY before they exist. A
			// rejection here restores the composer (PromptInput does that for an
			// async onSubmit), so the user does not lose the draft or the files.
			let attachmentPaths: string[] = [];
			if (message.files.length > 0) {
				try {
					attachmentPaths = await sendAttachments(await toFiles(message.files));
				} catch (error) {
					console.error(
						"[v2 TerminalRichInput] attachment upload failed",
						error,
					);
					toast.error(
						error instanceof AttachmentLimitError
							? error.message
							: message.files.length === 1
								? "Failed to attach the file"
								: "Failed to attach the files",
					);
					throw error;
				}
			}

			const text = prepareTerminalSubmission(message.text, attachmentPaths);
			if (text === null) return;
			if (chat) await chat.send(text);
			else {
				await sendToTerminalAgent({
					workspaceId,
					terminalId,
					text,
					submit: true,
				});
			}
			terminalRuntimeRegistry.scrollToBottom(terminalId, terminalInstanceId);
			track("terminal_rich_input_submitted", {
				workspace_id: workspaceId,
				message_length: text.length,
				line_count: text.split("\n").length,
				attachment_count: attachmentPaths.length,
			});
		},
		[
			terminalId,
			terminalInstanceId,
			workspaceId,
			sendAttachments,
			sendToTerminalAgent,
			chat,
		],
	);
	// The box is empty while its words are on their way. They come back when they aren't sent.
	const handleSubmit = useCallback(
		async (message: PromptInputMessage) => {
			const settle = sendingDraft(terminalId);
			try {
				await submit(message);
			} finally {
				settle();
			}
		},
		[submit, terminalId],
	);

	// Autofocus on open. A single focus() call can land before the Tiptap
	// editor exists (it is created asynchronously — immediatelyRender: false),
	// so retry across frames until focus is actually inside the overlay.
	const rootRef = useRef<HTMLDivElement | null>(null);
	const focusInput = controller.textInput.focus;
	const takesFocus = isOpen && (chat?.isActive ?? true);
	useEffect(() => {
		if (!takesFocus) return;
		let cancelled = false;
		const attempt = (triesLeft: number) => {
			if (cancelled || triesLeft <= 0) return;
			focusInput();
			requestAnimationFrame(() => {
				if (cancelled) return;
				const root = rootRef.current;
				if (root?.contains(document.activeElement)) return;
				attempt(triesLeft - 1);
			});
		};
		attempt(30);
		return () => {
			cancelled = true;
		};
	}, [takesFocus, focusInput]);

	const agentIcon = (
		<TerminalPaneIcon workspaceId={workspaceId} terminalId={terminalId} />
	);
	const sendButton = (
		<PromptInputSubmit className="size-[23px] rounded-full border border-transparent bg-foreground/10 p-[5px] shadow-none hover:bg-foreground/20">
			<ArrowUpIcon className="size-3.5 text-muted-foreground" />
		</PromptInputSubmit>
	);
	// Fleet: an answer drawn here takes the hint's place, and the box grows to fit it.
	const field = (
		<div
			ref={chat?.onField}
			className="relative grid w-full min-w-0 *:min-w-0 *:[grid-area:1/1] has-[[data-fleet-prompt-answer]]:caret-transparent [&:has([data-fleet-prompt-answer])_.is-editor-empty::before]:opacity-0!"
		>
			<TiptapPromptEditor
				cwd={cwd}
				searchFiles={searchFiles}
				pluginMentions={pluginMentions}
				slashCommands={slashCommands}
				placeholder={placeholder}
				onMenuOpenChange={setIsMenuOpen}
				className={chat && FLEET_CHAT_EDITOR_CLASSNAME}
			/>
		</div>
	);
	const form = (
		<PromptInput
			multiple
			maxFiles={10}
			maxFileSize={50 * 1024 * 1024}
			onError={(error) => toast.error(error.message)}
			className={
				chat
					? FLEET_CHAT_FORM_CLASSNAME
					: "rounded-[13px] bg-background [&>[data-slot=input-group]]:rounded-[13px] [&>[data-slot=input-group]]:border-[0.5px] [&>[data-slot=input-group]]:shadow-none [&>[data-slot=input-group]]:bg-foreground/[0.02]"
			}
			onSubmit={handleSubmit}
			onKeyDown={(e) => {
				if (e.key === "Escape") {
					e.stopPropagation();
					onClose();
				}
			}}
		>
			<PromptInputAttachments>
				{(file) => <PromptInputAttachment data={file} />}
			</PromptInputAttachments>
			{chat ? (
				<FleetChatRow mark={agentIcon} send={sendButton}>
					{field}
				</FleetChatRow>
			) : (
				<>
					{field}
					<PromptInputFooter>
						<span className="flex items-center pl-1">{agentIcon}</span>
						{sendButton}
					</PromptInputFooter>
				</>
			)}
		</PromptInput>
	);

	return (
		// Docked below the terminal rather than floating over it: opening adds
		// real layout height, which shrinks the flex-1 terminal box and drives
		// the terminal's ResizeObserver to refit + push content up (instead of
		// covering the last output lines). The grid-rows 0fr→1fr collapse
		// animates that height; the panel stays mounted so drafts and undo
		// survive close/reopen. inert + pointer-events-none keep the collapsed
		// panel out of mouse and tab reach.
		<div
			className={cn(
				"grid shrink-0 transition-[grid-template-rows] duration-150 ease-out",
				isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
			)}
		>
			<div
				ref={rootRef}
				inert={!isOpen || undefined}
				className={cn(
					"min-h-0 overflow-hidden transition-opacity duration-150 ease-out",
					isOpen ? "opacity-100" : "pointer-events-none opacity-0",
				)}
			>
				{/* Pane root pads p-2 (8px); pt-2 sets the gap to the terminal and
				    the mx-auto max-w keeps the card centered like the chat composer. */}
				<div
					className={cn(
						"relative mx-auto w-full max-w-[680px]",
						!chat && "pt-2",
					)}
				>
					{hotkeyText !== "Unassigned" && !chat && (
						<span className="pointer-events-none absolute top-5 right-3 z-10 text-xs text-muted-foreground/50">
							<Trans>{hotkeyText} to hide</Trans>
						</span>
					)}
					{chat ? (
						<FleetChatBox
							text={controller.textInput.value}
							placeholder={placeholder}
							staysOpen={isMenuOpen || controller.attachments.files.length > 0}
							onFocusInput={focusInput}
							onOpenHeight={chat.onOpenHeight}
						>
							{form}
						</FleetChatBox>
					) : (
						form
					)}
				</div>
			</div>
		</div>
	);
}
