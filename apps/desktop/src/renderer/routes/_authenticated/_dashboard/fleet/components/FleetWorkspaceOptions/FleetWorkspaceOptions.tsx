import { Trans, useLingui } from "@lingui/react/macro";
import type { PromptInputHandle } from "@superset/chat-ui/PromptInput";
import { MENU_ROW_CLASS } from "@superset/ui/lib/menu";
import { Popover, PopoverContent, PopoverTrigger } from "@superset/ui/popover";
import { cn } from "@superset/ui/utils";
import {
	EllipsisIcon,
	HistoryIcon,
	MicIcon,
	PaperclipIcon,
	Settings2Icon,
} from "lucide-react";
import { type ReactNode, type RefObject, useRef, useState } from "react";
import { PromptHistoryCommand } from "renderer/routes/_authenticated/components/DashboardNewWorkspaceModal/components/DashboardNewWorkspaceForm/PromptGroup/components/PromptHistoryCommand";

const ROW_CLASS = cn(
	MENU_ROW_CLASS,
	"flex w-full items-center text-left text-foreground outline-none hover:bg-accent focus-visible:bg-accent",
);

/**
 * What New Workspace rarely needs, behind three dots: files, dictation, where the files live,
 * the branch it starts from, how actions are approved, past prompts and the
 * naming instructions. `note` stays beside the dots, so a local checkout, a
 * pull request or another branch is never hidden.
 */
export function FleetWorkspaceOptions({
	composer,
	checkout,
	mode,
	note,
	onSelectPrompt,
	onEditNaming,
}: {
	composer: RefObject<PromptInputHandle | null>;
	checkout: ReactNode;
	mode: ReactNode;
	note: string | null;
	onSelectPrompt: (prompt: string) => void;
	/** Missing without a project that is set up. */
	onEditNaming?: () => void;
}) {
	const { t } = useLingui();
	const [open, setOpen] = useState(false);
	/** Closing would give the dots the keyboard, and Return would open them again. */
	const goesToPrompt = useRef(false);
	const pick = (run: (prompt: PromptInputHandle) => void) => {
		goesToPrompt.current = true;
		setOpen(false);
		if (composer.current) run(composer.current);
	};
	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<button
					type="button"
					data-fleet-workspace-options
					aria-label={t({ message: "More options" })}
					className={cn(
						"flex h-[26px] min-w-[26px] items-center justify-center gap-1.5 rounded-md px-1.5 text-muted-foreground text-xs transition-colors hover:bg-foreground/10 hover:text-foreground data-[state=open]:bg-foreground/10",
						note && "text-foreground",
					)}
				>
					<EllipsisIcon className="size-4 shrink-0" />
					{note && <span className="max-w-32 truncate">{note}</span>}
				</button>
			</PopoverTrigger>
			<PopoverContent
				align="start"
				className="w-64 p-1"
				onCloseAutoFocus={(event) => {
					if (!goesToPrompt.current) return;
					goesToPrompt.current = false;
					event.preventDefault();
					composer.current?.focus();
				}}
			>
				<div className="flex min-w-0 flex-wrap items-center gap-1 px-1 py-1 empty:hidden">
					{checkout}
					{mode}
				</div>
				<button
					type="button"
					className={ROW_CLASS}
					onClick={() => pick((prompt) => prompt.openFileDialog())}
				>
					<PaperclipIcon className="size-4 text-muted-foreground" />
					<Trans>Attach files</Trans>
				</button>
				<button
					type="button"
					className={ROW_CLASS}
					onClick={() => pick((prompt) => prompt.startDictation())}
				>
					<MicIcon className="size-4 text-muted-foreground" />
					<Trans>Dictate</Trans>
				</button>
				<PromptHistoryCommand
					onSelect={(prompt) => {
						onSelectPrompt(prompt);
						setOpen(false);
					}}
					tooltipLabel={t({ message: "Previous prompts" })}
				>
					<button type="button" className={ROW_CLASS}>
						<HistoryIcon className="size-4 text-muted-foreground" />
						<Trans>Previous prompts</Trans>
					</button>
				</PromptHistoryCommand>
				{onEditNaming && (
					<button type="button" className={ROW_CLASS} onClick={onEditNaming}>
						<Settings2Icon className="size-4 text-muted-foreground" />
						<Trans>Naming instructions</Trans>
					</button>
				)}
			</PopoverContent>
		</Popover>
	);
}
