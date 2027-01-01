import { HEADER_PILL_CLASS } from "@superset/ui/lib/header-pill";
import { cn } from "@superset/ui/utils";
import { createPortal } from "react-dom";
import { ProjectThumbnail } from "renderer/routes/_authenticated/components/ProjectThumbnail";
import { RenameInput } from "renderer/screens/main/components/WorkspaceSidebar/RenameInput";
import { readName } from "../../../../utils/queue";
import { editPrefix } from "../../../../utils/sessionRename";
import { FLEET_ICON_SIZE } from "../../../../utils/sidebarLayout";
import { FleetRowName } from "../../../FleetRowName";
import { FleetStageIcon } from "../../../FleetStageIcon";
import { useSessionRename } from "../../hooks/useSessionRename";
import type { SessionProject } from "../../types";
import { FleetSessionNameHead } from "../FleetSessionNameHead";

/**
 * The session's name as its sidebar row shows it, and the box a click or ⌃⌥R
 * opens.
 * While the box is open everything around it stays drawn. The box fills the
 * old name's space and its letters start where the name's did, so nothing in
 * the bar moves.
 */
export function FleetSessionNameField({
	workspace,
	project,
	headSlot = null,
	isPlaceUnsure = false,
	onRename,
}: {
	workspace: { id: string; hostId: string; name: string };
	project: SessionProject | null;
	/** Where the name goes at the top of the chat, when it goes there. */
	headSlot?: HTMLElement | null;
	/** Not drawn until it is known where the name goes, so it doesn't jump. */
	isPlaceUnsure?: boolean;
	/** False when the rename couldn't start. */
	onRename: (next: string) => boolean;
}) {
	const { name } = workspace;
	const rename = useSessionRename(name, onRename, headSlot !== null);
	if (headSlot)
		return (
			<>
				<span hidden data-clears-center="" />
				{createPortal(
					<FleetSessionNameHead project={project} rename={rename} />,
					headSlot,
				)}
			</>
		);

	const { shownName, draft, setDraft, heldWidth, submit, close, buttonProps } =
		rename;
	const prefix = draft === null ? "" : editPrefix(name);

	return (
		<div
			data-fleet-session-name=""
			className={cn(
				HEADER_PILL_CLASS,
				"max-w-[45cqw] shrink text-[13px]",
				draft !== null && "border-ring",
				isPlaceUnsure && draft === null && "invisible",
			)}
		>
			{project && (
				<span
					data-project-icon=""
					title={project.name}
					className="ml-1 flex shrink-0"
				>
					<ProjectThumbnail
						projectName={project.name}
						iconUrl={project.iconUrl}
						color={project.color}
						className={FLEET_ICON_SIZE}
					/>
				</span>
			)}
			{draft === null ? (
				<button
					{...buttonProps}
					type="button"
					aria-label="Rename session"
					className="flex h-[22px] min-w-0 max-w-full cursor-text items-center rounded-full pr-2.5 pl-1.5 font-medium outline-none hover:bg-foreground/8 focus-visible:bg-foreground/8"
				>
					<FleetRowName name={shownName} className="ml-0" tooltip withStage />
				</button>
			) : (
				<div
					style={{ minWidth: heldWidth }}
					onSelect={rename.onSelect}
					className="flex h-[22px] max-w-full items-center pr-1 pl-1.5 font-medium"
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
						className="field-sizing-content -ml-1 h-5 min-w-16 max-w-[calc(100%+4px)] grow bg-transparent px-1 font-medium outline-none"
					/>
					<FleetStageIcon
						stage={readName(name).stage}
						className="mr-1.5 ml-1.5 text-[11px]"
					/>
				</div>
			)}
		</div>
	);
}
