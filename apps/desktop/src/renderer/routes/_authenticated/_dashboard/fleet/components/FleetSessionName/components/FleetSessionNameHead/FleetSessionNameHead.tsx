import { HEADER_PILL_CLASS } from "@superset/ui/lib/header-pill";
import { cn } from "@superset/ui/utils";
import { MarqueeText } from "renderer/components/MarqueeText";
import { ProjectThumbnail } from "renderer/routes/_authenticated/components/ProjectThumbnail";
import { RenameInput } from "renderer/screens/main/components/WorkspaceSidebar/RenameInput";
import { readName } from "../../../../utils/queue";
import { firstLetter, splitFace } from "../../../../utils/sessionHead";
import { editableName, editPrefix } from "../../../../utils/sessionRename";
import { FLEET_GLASS_CLASSNAME } from "../../../FleetChatBox";
import { FleetStageIcon } from "../../../FleetStageIcon";
import type { SessionRename } from "../../hooks/useSessionRename";
import type { SessionProject } from "../../types";

/** The badge's 18 px square, 1.5 px larger on each side, cut from the 48 px circle. */
const BADGE_CUT =
	'path(evenodd, "M-9 -9H57V57H-9Z M38 30.5H46A6.5 6.5 0 0 1 52.5 37V45A6.5 6.5 0 0 1 46 51.5H38A6.5 6.5 0 0 1 31.5 45V37A6.5 6.5 0 0 1 38 30.5Z")';

/**
 * The session at the top of its chat, as the app shows a person: its emoji in a
 * circle with the project's icon on it, and its name under that, which a click
 * renames. A session with no emoji has its project's icon
 * in the circle. The circle is the message box's glass, so the chat blurs
 * behind it. The circle is cut away around the project's
 * icon, as the app cuts a face around its badge.
 */
export function FleetSessionNameHead({
	project,
	rename,
}: {
	project: SessionProject | null;
	rename: SessionRename;
}) {
	const { shownName, draft, setDraft, heldWidth, submit, close, buttonProps } =
		rename;
	const own = editableName(shownName);
	const { face, rest } = splitFace(draft ?? own);
	const prefix = editPrefix(shownName);
	const stage = (
		<FleetStageIcon
			stage={readName(shownName).stage}
			className="ml-1.5 text-[11px]"
		/>
	);
	const label = [prefix, rest || own].filter(Boolean).join(" ");
	const icon = (className: string) =>
		project && (
			<ProjectThumbnail
				projectName={project.name}
				iconUrl={project.iconUrl}
				color={project.color}
				className={className}
			/>
		);

	return (
		<div
			data-fleet-session-name=""
			className="flex flex-col items-center gap-[5px] pt-2"
		>
			<div title={project?.name} className="relative size-[48px]">
				<div
					data-session-face=""
					className={cn(
						"flex size-full items-center justify-center rounded-full text-[27px] leading-none",
						FLEET_GLASS_CLASSNAME,
					)}
					style={face && project ? { clipPath: BADGE_CUT } : undefined}
				>
					{face ? (
						<span aria-hidden="true">{face}</span>
					) : (
						(icon("size-[26px] rounded-[7px] text-sm") ?? (
							<span className="font-medium text-foreground/70 text-xl">
								{firstLetter(own).toUpperCase()}
							</span>
						))
					)}
				</div>
				{face && project && (
					<span
						data-project-badge=""
						className="absolute -right-[3px] -bottom-[2px] rounded-[5px] bg-background"
					>
						{icon("size-[18px] rounded-[5px] text-[10px] has-[img]:border-0")}
					</span>
				)}
			</div>
			<div
				className={cn(
					HEADER_PILL_CLASS,
					"pointer-events-auto h-6 max-w-[min(440px,calc(100%-2rem))] font-semibold text-[13px]",
					draft !== null && "border-ring",
				)}
			>
				{draft === null ? (
					<button
						{...buttonProps}
						type="button"
						aria-label="Rename session"
						className="flex h-5 min-w-0 max-w-full cursor-text items-center rounded-full px-2.5 outline-none hover:bg-foreground/8 focus-visible:bg-foreground/8"
					>
						<MarqueeText title={shownName} className="min-w-0">
							{label}
						</MarqueeText>
						{stage}
					</button>
				) : (
					<div
						style={{ minWidth: heldWidth }}
						onSelect={rename.onSelect}
						className="flex h-5 max-w-full items-center px-2.5"
					>
						{prefix && (
							<span className="shrink-0 whitespace-pre">{`${prefix} `}</span>
						)}
						<RenameInput
							value={draft}
							onChange={setDraft}
							onSubmit={submit}
							onCancel={close}
							focusAtOnce
							aria-label="Session name"
							className="field-sizing-content -mx-1 h-5 min-w-16 max-w-[calc(100%+8px)] grow bg-transparent px-1 pb-[3px] font-semibold outline-none"
						/>
						{stage}
					</div>
				)}
			</div>
		</div>
	);
}
