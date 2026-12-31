import { Plural, useLingui } from "@lingui/react/macro";
import { formatAge, formatNumber } from "@superset/i18n/format";
import { Popover, PopoverContent, PopoverTrigger } from "@superset/ui/popover";
import { cn } from "@superset/ui/utils";
import { Bot } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { useNow } from "renderer/hooks/useNow";
import { FLEET_GLASS_CLASSNAME } from "../../../FleetChatBox";

/** Reads as one row with the linked sessions beside it. */
export function ChatAgentsPillView({
	agents,
	isOpen,
	onOpenChange,
	onFocusBox,
	children,
}: {
	/** How many run, and when the first of them started. */
	agents: { count: number; since: number | null };
	isOpen: boolean;
	onOpenChange: (isOpen: boolean) => void;
	/** Puts the keyboard in the message box. False when this chat isn't the one the user is in. */
	onFocusBox: () => boolean;
	children: ReactNode;
}) {
	const { t } = useLingui();
	const now = useNow().getTime();
	const pill = useRef<HTMLButtonElement>(null);
	const hasClickedAway = useRef(false);
	return (
		<Popover open={isOpen} onOpenChange={onOpenChange}>
			<PopoverTrigger asChild>
				<button
					ref={pill}
					type="button"
					data-chat-agents=""
					className={cn(
						"relative flex h-7 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs outline-none after:absolute after:inset-0 after:rounded-full after:transition-colors hover:after:bg-foreground/8 focus-visible:ring-1 focus-visible:ring-ring aria-expanded:after:bg-foreground/12",
						FLEET_GLASS_CLASSNAME,
					)}
				>
					<Bot className="size-3.5 shrink-0 text-sky-500" />
					<span className="sr-only font-medium tabular-nums @[24rem]/over-box:not-sr-only">
						<Plural value={agents.count} one="# agent" other="# agents" />
					</span>
					<span
						aria-hidden="true"
						className="font-medium tabular-nums @[24rem]/over-box:hidden"
					>
						{formatNumber(agents.count)}
					</span>
					{agents.since !== null && (
						<span className="hidden text-muted-foreground tabular-nums @[22rem]/over-box:inline">
							{formatAge(agents.since, now)}
						</span>
					)}
				</button>
			</PopoverTrigger>
			<PopoverContent
				align="start"
				side="top"
				sideOffset={8}
				aria-label={t({ message: "Agents" })}
				onOpenAutoFocus={() => {
					hasClickedAway.current = false;
				}}
				onInteractOutside={(event) => {
					if (!pill.current?.contains(event.target as Node))
						hasClickedAway.current = true;
				}}
				onCloseAutoFocus={(event) => {
					const active = document.activeElement;
					const isElsewhere =
						hasClickedAway.current ||
						(active && active !== document.body && active !== pill.current);
					// Else the pill takes it.
					if (isElsewhere || onFocusBox()) event.preventDefault();
				}}
				className="max-h-[min(480px,var(--radix-popover-content-available-height))] w-80 overflow-y-auto rounded-xl border-border/60 p-1 shadow-sm"
			>
				{children}
			</PopoverContent>
		</Popover>
	);
}
