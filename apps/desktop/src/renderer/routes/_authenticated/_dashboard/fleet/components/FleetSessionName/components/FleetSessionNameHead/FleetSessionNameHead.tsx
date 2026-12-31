import { HEADER_PILL_CLASS } from "@superset/ui/lib/header-pill";
import { cn } from "@superset/ui/utils";
import { MarqueeText } from "renderer/components/MarqueeText";
import { ProjectThumbnail } from "renderer/routes/_authenticated/components/ProjectThumbnail";
import { RenameInput } from "renderer/screens/main/components/WorkspaceSidebar/RenameInput";
import { firstLetter, splitFace } from "../../../../utils/sessionHead";
import { editableName, editPrefix } from "../../../../utils/sessionRename";
import { FLEET_GLASS_CLASSNAME } from "../../../FleetChatBox";
import type { SessionRename } from "../../hooks/useSessionRename";
import type { SessionProject } from "../../types";

/**
 * The session at the top of its chat, as the app shows a person: its emoji in a
 * circle with the project's icon on it, and its name under that, which a click
 * renames. A session with no emoji has its project's icon
 * in the circle. The circle is the message box's glass, so the chat blurs
 * behind it.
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
			<div
				title={project?.name}
				className={cn(
					"relative flex size-12 items-center justify-center rounded-full text-[27px] leading-none",
					FLEET_GLASS_CLASSNAME,
				)}
			>
				{face ? (
					<>
						<span aria-hidden="true">{face}</span>
						<span className="absolute -right-[3px] -bottom-0.5 rounded-[5px] bg-background outline-2 outline-background">
							{icon("size-[18px] rounded-[5px] text-[10px]")}
						</span>
					</>
				) : (
					(icon("size-[26px] rounded-[7px] text-sm") ?? (
						<span className="font-medium text-foreground/70 text-xl">
							{firstLetter(own).toUpperCase()}
						</span>
					))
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
					</div>
				)}
			</div>
		</div>
	);
}
