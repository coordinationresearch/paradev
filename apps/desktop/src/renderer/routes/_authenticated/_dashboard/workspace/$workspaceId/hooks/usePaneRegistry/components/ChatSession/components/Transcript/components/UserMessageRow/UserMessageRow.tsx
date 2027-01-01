import { Trans, useLingui } from "@lingui/react/macro";
import {
	continuationKind,
	readBookkeeping,
	splitQuotedReplies,
	transcriptItemKey,
	userMessageText,
	withQuotedReplies,
} from "@superset/chat/core";
import type { AvailableCommand, UserMessage } from "@superset/chat/protocol";
import { AttachmentFileCard } from "@superset/chat-ui/AttachmentFileCard";
import { Message } from "@superset/ui/ai-elements/message";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@superset/ui/collapsible";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import { ChevronRight, Pencil, Play, Zap } from "lucide-react";
import { useState } from "react";
import { DriverLabel } from "renderer/routes/_authenticated/_dashboard/components/DriverLabel";
import { useChatPaneActions } from "../../../../providers/ChatPaneActionsProvider";
import {
	attachmentDisplayName,
	parseAttachmentTags,
} from "../../../../utils/attachmentTags";
import {
	elementsAfter,
	type MessageSegment,
	splitByElements,
} from "../../../../utils/messageElements";
import { firstWebLink } from "../../../../utils/webLinks";
import { CopyButton } from "../../../CopyButton";
import { useHeldBack } from "../../providers/HeldBackProvider";
import { messageWords } from "../../utils/messageWords";
import { AttachmentImage } from "../AttachmentImage";
import { DetailScroll } from "../DetailScroll";
import { MessageTime } from "../MessageTime";
import { AttachmentPartImage } from "./components/AttachmentPartImage";
import { AutomationName } from "./components/AutomationName";
import { PastedTextBlock } from "./components/PastedTextBlock";
import { QuotedReplyBlock } from "./components/QuotedReplyBlock";
import { SendingCaption } from "./components/SendingCaption";
import { StartedByLabel } from "./components/StartedByLabel";
import { UserBubble } from "./components/UserBubble";
import { UserLinkCard } from "./components/UserLinkCard";
import { UserMessageEditor } from "./components/UserMessageEditor";
import { UserMessageText } from "./components/UserMessageText";
import { textElementsFromText } from "./utils/textElementsFromText";

function BookkeepingRow({ label }: { label: string }) {
	return (
		<div className="flex min-w-0 items-center py-1 font-sans text-foreground/50 text-sm">
			<span className="min-w-0 truncate first-letter:uppercase">{label}</span>
		</div>
	);
}

export function UserMessageRow({
	commands,
	harness,
	isFollowed = false,
	isJoined = false,
	item,
	pending,
	sender,
}: {
	item: UserMessage;
	sender?: string | undefined;
	commands?: ReadonlyMap<string, AvailableCommand> | undefined;
	/** Which harness spelled this turn; its reader decides what is bookkeeping. */
	harness: string | undefined;
	pending?: boolean | undefined;
	/** It sits close under the message before it. */
	isJoined?: boolean | undefined;
	/** The next message sits close under it, so that one has the tail. */
	isFollowed?: boolean | undefined;
}) {
	const { t } = useLingui();
	const raw = userMessageText(item);
	const note = readBookkeeping(harness, raw);
	const { automation, text, attachments, pastedTexts, quotes } =
		parseAttachmentTags(raw);
	const automationPrefix = automation?.prefix ?? "";
	const prompt = raw.slice(automationPrefix.length);
	const elements = elementsAfter(
		item.content.find((part) => part.type === "text")?.elements,
		automationPrefix + prompt.slice(0, splitQuotedReplies(prompt).offset),
	);
	const segments: MessageSegment[] = splitByElements(
		text,
		elements?.length ? elements : textElementsFromText(text, commands),
	);
	const isOnePress = item.content.some(
		(part) => part.type === "text" && part.isOnePress === true,
	);
	const startedBy = item.content
		.map((part) => part.type === "text" && part.startedBy)
		.find((name) => typeof name === "string");
	const { sessionId, editMessage, editableMessageIds, workspaceId } =
		useChatPaneActions();
	const [editing, setEditing] = useState(false);
	const heldBack = useHeldBack(item.id);
	const continuation = continuationKind(item);
	if (continuation && !heldBack) {
		return (
			<div className="flex items-center gap-1.5 text-muted-foreground text-xs">
				<Play aria-hidden className="size-3.5 shrink-0" />
				<span>
					{pending ? (
						<Trans>Continuing…</Trans>
					) : continuation === "after_update" ? (
						<Trans>Resumed after update</Trans>
					) : (
						<Trans>Resumed</Trans>
					)}
				</span>
			</div>
		);
	}
	if (note && !pending) return <BookkeepingRow label={note.label} />;

	const images = attachments.filter((attachment) =>
		attachment.type.startsWith("image/"),
	);
	const parts = item.content.flatMap((content) =>
		content.type === "attachment" ? [content] : [],
	);
	const partKey = (part: (typeof parts)[number], index: number) =>
		part.fileId ?? part.attachmentId ?? `${part.name}-${index}`;
	const imageParts = parts.filter((part) => part.mimeType.startsWith("image/"));
	const files = [
		...attachments
			.filter((attachment) => !attachment.type.startsWith("image/"))
			.map((attachment) => ({
				key: attachment.path,
				name: attachmentDisplayName(attachment),
				mediaType: attachment.type,
			})),
		...parts
			.filter((part) => !part.mimeType.startsWith("image/"))
			.map((part, index) => ({
				key: partKey(part, index),
				name: part.name,
				mediaType: part.mimeType,
			})),
	];
	const copyable =
		(text.length > 0 || pastedTexts.length > 0 || quotes.length > 0) &&
		!pending;
	const copyText = messageWords({ quotes, text, pastedTexts });
	const quoteBlocks = quotes.length > 0 && (
		<div className="ml-auto flex w-full flex-col items-end gap-1.5">
			{quotes.map((quote, index) => (
				<QuotedReplyBlock key={`${index}:${quote}`} text={quote} />
			))}
		</div>
	);
	const editable =
		copyable &&
		editMessage !== undefined &&
		editableMessageIds?.has(item.id) === true &&
		attachments.length === 0 &&
		pastedTexts.length === 0 &&
		files.length === 0 &&
		imageParts.length === 0;
	if (editing && editable) {
		return (
			<Message className="pt-1.5 pb-5 pl-10" from="user">
				{quoteBlocks}
				<UserMessageEditor
					initialText={text}
					onCancel={() => setEditing(false)}
					onSubmit={(edited) => {
						setEditing(false);
						editMessage(
							item.id,
							automationPrefix + withQuotedReplies(quotes, edited),
						);
					}}
				/>
			</Message>
		);
	}
	const bubble = text && (
		<UserBubble
			hasTail={!isFollowed}
			isFromAgent={item.from === "parent"}
			isWaiting={heldBack !== null}
		>
			<div className="break-words text-sm" data-find-item={item.id}>
				<UserMessageText commands={commands} segments={segments} />
			</div>
		</UserBubble>
	);
	const isBeside = isFollowed && Boolean(bubble);
	const actions = copyable && (
		<div
			className={cn(
				"flex items-center gap-2 text-muted-foreground/60 opacity-0 transition-opacity focus-within:opacity-100 in-data-walked:opacity-100 group-hover/message:opacity-100",
				isBeside
					? "-ml-10 h-8 flex-1 basis-0 flex-row-reverse flex-wrap self-center overflow-hidden py-1 pr-2"
					: "-mt-1.5 justify-end pr-5",
				isBeside && (editable ? "min-w-15" : "min-w-0"),
			)}
		>
			<MessageTime
				atMs={item.startedAtMs}
				className={cn(isBeside && "order-last")}
			/>
			<CopyButton
				label={t({ message: "Copy message" })}
				text={copyText}
				tooltip
			/>
			{editable && (
				<Tooltip>
					<TooltipTrigger asChild>
						<button
							aria-label={t({ message: "Edit message" })}
							data-edit-message=""
							className="rounded p-1 text-muted-foreground/60 transition-colors hover:bg-secondary hover:text-foreground"
							onClick={() => setEditing(true)}
							type="button"
						>
							<Pencil className="size-3.5" />
						</button>
					</TooltipTrigger>
					<TooltipContent>
						<Trans>Edit message</Trans>
					</TooltipContent>
				</Tooltip>
			)}
		</div>
	);
	const bubbleRow = bubble && (
		<div
			className={cn(
				"flex",
				heldBack ? "-ml-10 items-center justify-end gap-1.5 *:ml-0!" : "w-full",
			)}
		>
			{heldBack ? heldBack.actions : isBeside && actions}
			{bubble}
		</div>
	);
	const webLink =
		workspaceId && item.from !== "parent" ? firstWebLink(text) : null;
	return (
		<Message
			className={cn(
				"group/message pl-10",
				isJoined ? "pt-0" : "pt-1.5",
				copyable || pending || isFollowed ? "pb-0" : "pb-5",
			)}
			from="user"
		>
			{sender && (
				<span className="self-end font-sans text-foreground/45 text-xs">
					{sender}
				</span>
			)}
			{isOnePress && !isJoined && <DriverLabel />}
			{startedBy && <StartedByLabel name={startedBy} />}
			{automation && (
				<Collapsible className="ml-auto w-full max-w-[min(100%,36rem)]">
					<CollapsibleTrigger className="group/trigger ml-auto flex max-w-full items-center gap-1.5 rounded py-1 font-sans text-foreground/50 text-sm transition-colors hover:text-foreground/80">
						<Zap className="size-3.5 shrink-0" />
						{automation.id && sessionId ? (
							<AutomationName id={automation.id} sessionId={sessionId} />
						) : (
							<Trans>Automation</Trans>
						)}
						<ChevronRight className="size-3 shrink-0 transition-transform group-data-[state=open]/trigger:rotate-90" />
					</CollapsibleTrigger>
					<CollapsibleContent className="mt-1 border-border/60 border-l pl-3">
						<DetailScroll contentKey={item.id} focusable>
							<pre className="whitespace-pre-wrap break-words font-mono text-muted-foreground text-xs select-text">
								{automationPrefix.trimEnd()}
							</pre>
						</DetailScroll>
					</CollapsibleContent>
				</Collapsible>
			)}
			{(images.length > 0 || imageParts.length > 0) && (
				<div className="ml-auto flex max-w-[min(100%,36rem)] flex-wrap justify-end gap-2">
					{images.map((image) => (
						<AttachmentImage
							key={image.path}
							owner={transcriptItemKey(item)}
							name={attachmentDisplayName(image)}
							path={image.path}
							type={image.type}
						/>
					))}
					{imageParts.map((part, index) => (
						<AttachmentPartImage key={partKey(part, index)} part={part} />
					))}
				</div>
			)}
			{files.length > 0 && (
				<div className="ml-auto flex max-w-[min(100%,36rem)] flex-wrap justify-end gap-2">
					{files.map((file) => (
						<AttachmentFileCard
							className="w-auto min-w-40 max-w-72"
							key={file.key}
							name={file.name}
							mediaType={file.mediaType}
						/>
					))}
				</div>
			)}
			{pastedTexts.length > 0 && (
				<div className="ml-auto flex w-full flex-col items-end gap-1.5">
					{pastedTexts.map((pasted, index) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: pastes have no identity beyond their order
						<PastedTextBlock key={index} text={pasted} />
					))}
				</div>
			)}
			{quoteBlocks}
			{webLink && !heldBack ? (
				<UserLinkCard
					{...webLink}
					beside={isBeside && actions}
					itemId={item.id}
				>
					{bubbleRow}
				</UserLinkCard>
			) : (
				bubbleRow
			)}
			{!isBeside && actions}
			{!text && heldBack?.actions && (
				<div className="flex justify-end pr-6">{heldBack.actions}</div>
			)}
			{pending && !isFollowed && !heldBack && (
				<div className="-mt-1.5 flex h-6 items-center justify-end pr-6">
					<SendingCaption />
				</div>
			)}
		</Message>
	);
}
