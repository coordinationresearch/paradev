import { Trans, useLingui } from "@lingui/react/macro";
import type { AgentMessage } from "@superset/chat/protocol";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import { Split } from "lucide-react";
import type { ReactNode } from "react";
import type { ChatForkTarget } from "../../../../types";
import { CopyButton } from "../../../CopyButton";
import { MessageTime } from "../MessageTime";

const DOT_CLASSNAME = "not-first:before:content-['·']";
const PART_CLASSNAME = cn(
	"empty:hidden not-first:before:mr-1.5",
	DOT_CLASSNAME,
);

export function ReplyFooter({
	canForkToWorktree = true,
	partial = false,
	item,
	onFork,
	text,
	worked,
	children,
}: {
	item: AgentMessage;
	text: string;
	onFork?: ((target: ChatForkTarget) => void) | undefined;
	canForkToWorktree?: boolean;
	partial?: boolean;
	/** How long the turn took, first on the line. */
	worked?: ReactNode;
	/** After the time. */
	children?: ReactNode;
}) {
	const { t } = useLingui();
	return (
		<div className="@container">
			<div className="flex flex-wrap items-center gap-x-1.5 text-foreground/50 text-sm">
				{worked}
				<div
					className={cn(
						"chat-footer-details flex min-w-0 flex-wrap items-center gap-x-1.5 py-1 transition-opacity",
						DOT_CLASSNAME,
					)}
				>
					<MessageTime
						atMs={item.completedAtMs ?? item.startedAtMs}
						className="shrink-0 text-sm"
					/>
					<span className={cn("flex shrink-0 items-center", PART_CLASSNAME)}>
						{children}
					</span>
					{item.model && (
						<span
							className={cn("min-w-0 max-w-48 truncate", PART_CLASSNAME)}
							title={item.model}
						>
							{item.model}
						</span>
					)}
				</div>
				{onFork && (
					<DropdownMenu>
						<Tooltip>
							<TooltipTrigger asChild>
								<DropdownMenuTrigger
									aria-label={t({ message: "Branch this conversation" })}
									className="chat-footer-details rounded p-1 transition-colors hover:bg-secondary hover:text-foreground"
								>
									<Split className="size-3.5" />
								</DropdownMenuTrigger>
							</TooltipTrigger>
							<TooltipContent>
								<Trans>Branch this conversation</Trans>
							</TooltipContent>
						</Tooltip>
						<DropdownMenuContent align="start" className="w-72">
							<DropdownMenuItem
								className="flex-col items-start gap-0.5"
								onSelect={() => onFork("workspace")}
							>
								<span className="text-xs">
									<Trans>Branch in this workspace</Trans>
								</span>
								<span className="text-[11px] text-muted-foreground">
									<Trans>
										The agent copies the conversation; the branch opens in a new
										tab
									</Trans>
								</span>
							</DropdownMenuItem>
							{canForkToWorktree && (
								<DropdownMenuItem
									className="flex-col items-start gap-0.5"
									onSelect={() => onFork("worktree")}
								>
									<span className="text-xs">
										<Trans>Branch in a new worktree</Trans>
									</span>
									<span className="text-[11px] text-muted-foreground">
										<Trans>
											A new workspace off this branch, with the conversation
											handed to a fresh agent
										</Trans>
									</span>
								</DropdownMenuItem>
							)}
						</DropdownMenuContent>
					</DropdownMenu>
				)}
				{text && (
					<CopyButton
						text={text}
						showLabel
						className="chat-footer-copy relative text-inherit text-sm"
						labelClassName="@max-md:sr-only"
						label={
							partial
								? t({ message: "Copy partial response" })
								: t({ message: "Copy response" })
						}
					/>
				)}
			</div>
		</div>
	);
}
