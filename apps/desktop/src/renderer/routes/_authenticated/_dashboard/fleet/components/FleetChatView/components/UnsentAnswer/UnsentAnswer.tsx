import { Trans, useLingui } from "@lingui/react/macro";
import { Message, MessageContent } from "@superset/ui/ai-elements/message";
import { useCopyToClipboard } from "renderer/hooks/useCopyToClipboard";
import type { FleetMiss } from "../../../../utils/fleetAsks";
import { UnsentButton } from "../UnsentButton";
import { unsentReason } from "./utils/unsentReason";

/** An answer of the user's that didn't go, as a message at the end of the chat, until the user removes it or sends another. */
export function UnsentAnswer({
	miss,
	agentName,
	onRemove,
}: {
	miss: FleetMiss;
	agentName: string;
	onRemove: () => void;
}) {
	const { copied, failed, copyToClipboard } = useCopyToClipboard(1500);
	const { t } = useLingui();
	const reason = unsentReason(miss, {
		movedOn: t({ message: `${agentName} had moved on.` }),
		look: t({ message: "Look in the terminal before you answer again." }),
	});
	return (
		<Message
			data-fleet-unsent-answer=""
			className="gap-1.5 px-4 pt-3 pl-14"
			from="user"
		>
			<MessageContent className="max-w-[min(100%,36rem)] whitespace-pre-wrap break-words border border-muted-foreground/50 border-dashed font-sans group-[.is-user]:rounded-(--radius-chat) group-[.is-user]:bg-transparent group-[.is-user]:px-3.5 group-[.is-user]:py-2 group-[.is-user]:text-foreground/70">
				{miss.pick.text}
			</MessageContent>
			<div className="flex flex-wrap items-center justify-end gap-x-3 text-muted-foreground text-xs">
				<output className="min-w-0 break-words text-right">
					<span className="font-medium text-amber-700 dark:text-amber-400">
						{miss.uncertain ? (
							<Trans>May have been sent.</Trans>
						) : (
							<Trans>Not sent.</Trans>
						)}
					</span>
					{reason && ` ${reason}`}
				</output>
				<UnsentButton
					onClick={() => void copyToClipboard(miss.pick.text).catch(() => {})}
				>
					{failed ? (
						<Trans>Couldn't copy</Trans>
					) : copied ? (
						<Trans>Copied</Trans>
					) : (
						<Trans>Copy</Trans>
					)}
				</UnsentButton>
				<UnsentButton onClick={onRemove}>
					<Trans>Remove</Trans>
				</UnsentButton>
			</div>
		</Message>
	);
}
