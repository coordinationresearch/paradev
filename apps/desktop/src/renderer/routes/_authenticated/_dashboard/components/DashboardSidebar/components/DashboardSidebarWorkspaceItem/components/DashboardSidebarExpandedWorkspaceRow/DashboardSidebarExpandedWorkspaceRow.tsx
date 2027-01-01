import { Trans, useLingui } from "@lingui/react/macro";
import { AvatarStack } from "@superset/ui/atoms/AvatarStack";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import { useNavigate } from "@tanstack/react-router";
import {
	type ComponentPropsWithoutRef,
	forwardRef,
	type KeyboardEventHandler,
	type MouseEventHandler,
	useEffect,
	useRef,
} from "react";
import { HiCheck } from "react-icons/hi2";
import { LuArchive } from "react-icons/lu";
import { useFocusVisible } from "renderer/hooks/useFocusVisible";
import { HotkeyLabel } from "renderer/hotkeys";
import { usePullRequestLinkPolicy } from "renderer/lib/clickPolicy";
import { openPullRequestLink } from "renderer/lib/github/openPullRequestLink";
import { DevFace } from "renderer/routes/_authenticated/_dashboard/chats/components/DevFace";
import { useDashboardSidebarWorkspacePorts } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/providers/DashboardSidebarPortsProvider";
import { FleetMacColumn } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetMacColumn";
import { FleetMacMark } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetMacMark";
import { FleetPriorityMark } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetPriorityMark";
import { FleetRowEnd } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetRowEnd";
import { FleetRowMark } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetRowMark";
import { FleetRowName } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetRowName";
import { FleetRowSaid } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetRowSaid";
import { FleetRowStage } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetRowStage";
import { FleetRowTimeColumn } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetRowTimeColumn";
import { FleetRowTrouble } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetRowTrouble";
import { FleetStepMark } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetStepMark";
import { FleetTypeMark } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetTypeMark";
import { useIsNewSession } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useIsNewSession";
import { useRowStage } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useRowStage";
import { skipsActiveRowScroll } from "renderer/routes/_authenticated/_dashboard/fleet/utils/activeRowScroll";
import { asksForALook } from "renderer/routes/_authenticated/_dashboard/fleet/utils/asksForALook";
import { useFleetSettings } from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetSettings";
import { useMacGone } from "renderer/routes/_authenticated/_dashboard/fleet/utils/goneMacs";
import { useRowOpenMark } from "renderer/routes/_authenticated/_dashboard/fleet/utils/openMark";
import { editPrefix } from "renderer/routes/_authenticated/_dashboard/fleet/utils/sessionRename";
import {
	FLEET_ARCHIVE_PLACE,
	FLEET_BUTTONS_HIDE_TYPE,
	FLEET_DOT_ROW_CLASS,
	FLEET_GONE_OPEN_ROW_CLASS,
	FLEET_GONE_ROW_CLASS,
	FLEET_NEW_DOT_END,
	FLEET_ROW_SHAPE,
	FLEET_STAGE_SLOT,
	fleetCleanRowClass,
	fleetRowClass,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/sidebarLayout";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { ProjectThumbnail } from "renderer/routes/_authenticated/components/ProjectThumbnail";
import { getStatusTooltip } from "renderer/screens/main/components/StatusIndicator";
import { RenameInput } from "renderer/screens/main/components/WorkspaceSidebar/RenameInput";
import { useBoxPressure } from "renderer/stores/box-pressure";
import { useInlineWorkspacePortsEnabled } from "renderer/stores/inline-workspace-ports";
import { usePullRequestPaneIntent } from "renderer/stores/pull-request-pane-intent";
import type { ActivePaneStatus } from "shared/tabs-types";
import type {
	DashboardSidebarWorkspace,
	DashboardSidebarWorkspaceIndentation,
} from "../../../../types";
import { DashboardSidebarWorkspaceQueuedBadge } from "../DashboardSidebarWorkspaceQueuedBadge";
import { DashboardSidebarOpenCloudHostGlyph } from "./components/DashboardSidebarOpenCloudHostGlyph";
import { DashboardSidebarPortsChip } from "./components/DashboardSidebarPortsChip";
import { DashboardSidebarRowEventBoundary } from "./components/DashboardSidebarRowEventBoundary";
import { DashboardSidebarWorkspaceChips } from "./components/DashboardSidebarWorkspaceChips";
import { DashboardSidebarWorkspaceHostGlyph } from "./components/DashboardSidebarWorkspaceHostGlyph";
import { DashboardSidebarWorkspaceLeadIndicator } from "./components/DashboardSidebarWorkspaceLeadIndicator";

interface DashboardSidebarExpandedWorkspaceRowProps
	extends ComponentPropsWithoutRef<"div"> {
	workspace: DashboardSidebarWorkspace;
	isActive: boolean;
	isRenaming: boolean;
	renameValue: string;
	shortcutLabel?: string;
	workspaceStatus?: ActivePaneStatus | null;
	isUnread?: boolean;
	isInSection?: boolean;
	indentation?: DashboardSidebarWorkspaceIndentation;
	isBulkSelectable?: boolean;
	isSelected?: boolean;
	/** Present when rendered in the Pinned section: shows the project avatar. */
	/** projectName is null for pinned project-less "session" workspaces. */
	pinnedContext?: { projectName: string | null; projectIconUrl: string | null };
	/** The Dev that created the workspace, shown by its face. */
	creatorDevId?: string | null;
	onClick?: MouseEventHandler<HTMLDivElement>;
	onKeyboardActivate?: KeyboardEventHandler<HTMLDivElement>;
	onWorkspaceChipsClick?: MouseEventHandler<HTMLDivElement>;
	onDoubleClick?: () => void;
	onCloseWorkspaceClick: () => void;
	onRemoveFromSidebarClick: () => void;
	onRenameValueChange: (value: string) => void;
	onSubmitRename: () => void;
	onCancelRename: () => void;
}

export const DashboardSidebarExpandedWorkspaceRow = forwardRef<
	HTMLDivElement,
	DashboardSidebarExpandedWorkspaceRowProps
>(
	(
		{
			workspace,
			isActive,
			isRenaming,
			renameValue,
			shortcutLabel,
			workspaceStatus = null,
			isUnread = false,
			isInSection = false,
			indentation,
			isBulkSelectable = false,
			isSelected = false,
			pinnedContext,
			creatorDevId,
			onClick,
			onKeyboardActivate,
			onWorkspaceChipsClick,
			onDoubleClick,
			onCloseWorkspaceClick,
			onRemoveFromSidebarClick,
			onRenameValueChange,
			onSubmitRename,
			onCancelRename,
			className,
			...props
		},
		ref,
	) => {
		const { t } = useLingui();
		const resolvedIndentation =
			indentation ?? (isInSection ? "grouped" : "workspace");
		const {
			hostType,
			hostIsOnline,
			name,
			branch,
			pullRequest,
			pendingTransaction,
			isMine,
			creator,
		} = workspace;
		const isPending = pendingTransaction?.type === "insert";
		const openMark = useRowOpenMark(workspace.id, isActive && !isSelected);
		const localRef = useRef<HTMLDivElement>(null);
		const navigate = useNavigate();
		const linkPolicy = usePullRequestLinkPolicy();
		// Drives the name's hover-reveal for keyboard users: the row, not the
		// name span, is what's actually tabbable.
		const {
			isFocusVisible: isFocused,
			onFocus: handleRowFocus,
			onBlur: handleRowBlur,
		} = useFocusVisible();

		useEffect(() => {
			if (!isActive) return;
			const frame = requestAnimationFrame(() => {
				// Fleet: a marked session has a second row, in Priority.
				if (skipsActiveRowScroll(localRef.current, workspace.id)) return;
				localRef.current?.scrollIntoView({
					block: "nearest",
					behavior: "smooth",
				});
			});
			return () => cancelAnimationFrame(frame);
		}, [isActive, workspace.id]);

		// Fleet: a row with a stage is its name and time; the hover card has the rest.
		const rowStage = useRowStage(workspace);
		const isMacGone = useMacGone(workspace.hostId) && hostIsOnline === false;
		const isCopy = pinnedContext !== undefined;
		const isClean =
			!isPending &&
			workspace.sandbox?.status !== "failed" &&
			workspace.sandbox?.status !== "provisioning" &&
			(isCopy || rowStage !== null);
		const hangsMark = isClean && !isCopy;
		const renamePrefix = isCopy || hangsMark ? "" : editPrefix(name);

		const showsMac = useFleetSettings((state) => state.showsMacs) && isClean;

		const isDetailed = useFleetSettings(
			({ rowHeight }) => rowHeight === "detailed",
		);

		const isNew = useIsNewSession(workspace);
		const showsNewDot =
			isNew && !isClean && !isPending && workspaceStatus !== "failed";

		const creationStatusText = isPending ? t({ message: "Creating…" }) : null;
		const isCloudWorkspace = hostType === "cloud";
		const boxPressure = useBoxPressure(isCloudWorkspace ? workspace.id : null);
		const closeLabel = t({ message: "Archive workspace" });
		// The slot stays the PR's button whatever glyph precedence puts in it,
		// so a working row's PR is one click away, as before.
		const showsPullRequest = !isPending && pullRequest !== null;
		const inlinePortsEnabled = useInlineWorkspacePortsEnabled();
		const portGroup = useDashboardSidebarWorkspacePorts(workspace.id);
		const ports =
			inlinePortsEnabled && !isPending ? (portGroup?.ports ?? []) : [];
		const sandboxStatus = workspace.sandbox?.status ?? null;
		const sandboxLabel =
			workspace.sandbox &&
			(sandboxStatus === "failed" || sandboxStatus === "provisioning")
				? t(workspace.sandbox.label)
				: null;
		const leadIndicator = (
			<DashboardSidebarWorkspaceLeadIndicator
				workspaceStatus={workspaceStatus}
				isCreatePending={isPending}
				sandboxStatus={sandboxStatus}
				pullRequestState={pullRequest?.state ?? null}
			/>
		);

		// The check takes the row's last place, so picking a row moves nothing.
		const showsCheck = hangsMark && isSelected;
		const check = (
			<span
				data-fleet-check=""
				className={cn(FLEET_STAGE_SLOT, "text-foreground")}
			>
				<HiCheck className="size-3.5" />
			</span>
		);

		return (
			<div
				ref={(node) => {
					localRef.current = node;
					if (typeof ref === "function") ref(node);
					else if (ref) ref.current = node;
				}}
				className={cn(
					"relative mx-2 rounded-md text-left text-sm transition-colors",
					FLEET_ROW_SHAPE,
					isActive && "bg-fill-selected",
					isSelected && "bg-fill-selected",
					onClick &&
						(isSelected
							? "hover:bg-fill-selected"
							: isActive
								? "hover:bg-fill-selected"
								: "hover:bg-fill-hover"),
					className,
				)}
				data-selected={isSelected || undefined}
				data-fleet-row={workspace.id}
				data-fleet-gone={isMacGone || undefined}
				data-fleet-open={openMark}
				{...props}
			>
				<FleetStepMark workspaceId={workspace.id} />
				{/* biome-ignore lint/a11y/useSemanticElements: The row contains nested action buttons, so it cannot be a native button. */}
				<div
					role="button"
					tabIndex={0}
					aria-disabled={isPending ? true : undefined}
					aria-pressed={isBulkSelectable ? isSelected : undefined}
					onClick={onClick}
					onKeyDown={(event) => {
						if (onClick && (event.key === "Enter" || event.key === " ")) {
							event.preventDefault();
							event.stopPropagation();
							onKeyboardActivate?.(event);
						}
					}}
					onDoubleClick={onDoubleClick}
					onFocus={handleRowFocus}
					onBlur={handleRowBlur}
					className={cn(
						"group relative flex h-7 w-full items-center pr-2",
						resolvedIndentation === "top-level"
							? "pl-2"
							: resolvedIndentation === "grouped"
								? "pl-10"
								: "pl-6",
						onClick && "cursor-pointer",
						fleetRowClass(resolvedIndentation),
						isClean && fleetCleanRowClass(isCopy),
						isClean && FLEET_DOT_ROW_CLASS,
						isMacGone && FLEET_GONE_ROW_CLASS,
						isMacGone && isActive && FLEET_GONE_OPEN_ROW_CLASS,
					)}
				>
					{hangsMark ? (
						<FleetRowMark workspaceId={workspace.id} name={name || branch} />
					) : isSelected ? (
						<span className="mr-2 flex size-4 shrink-0 items-center justify-center text-foreground">
							<HiCheck className="size-3.5" />
						</span>
					) : isClean ? null : showsPullRequest && pullRequest ? (
						<button
							type="button"
							onClick={(event) => {
								event.stopPropagation();
								// Lands in the workspace with its PR pane open, rather
								// than on GitHub; the pane keeps the GitHub link.
								openPullRequestLink(
									pullRequest.url,
									linkPolicy.getAction(event),
									(ref, placement) => {
										usePullRequestPaneIntent.getState().request({
											workspaceId: workspace.id,
											...ref,
											placement,
										});
										void navigateToWorkspace(workspace.id, navigate);
									},
								);
							}}
							onKeyDown={(event) => {
								if (event.key === "Enter" || event.key === " ") {
									event.stopPropagation();
								}
							}}
							aria-label={t({
								message: `Open pull request #${pullRequest.number}`,
							})}
							className="mr-2 flex size-4 shrink-0 cursor-pointer items-center justify-center rounded hover:bg-foreground/10"
						>
							{leadIndicator}
						</button>
					) : sandboxLabel || (workspaceStatus && !isPending) ? (
						<Tooltip delayDuration={500}>
							<TooltipTrigger asChild>
								<span className="mr-2 flex size-4 shrink-0 items-center justify-center">
									{leadIndicator}
								</span>
							</TooltipTrigger>
							<TooltipContent side="right" sideOffset={8}>
								<p className="text-xs font-medium">
									{sandboxLabel ??
										(workspaceStatus
											? getStatusTooltip(workspaceStatus)
											: null)}
								</p>
							</TooltipContent>
						</Tooltip>
					) : (
						<span className="mr-2 flex size-4 shrink-0 items-center justify-center">
							{leadIndicator}
						</span>
					)}

					{creatorDevId && (
						<DevFace devId={creatorDevId} size={16} className="mr-2" />
					)}

					{pinnedContext && (
						<Tooltip delayDuration={500} disableHoverableContent>
							<TooltipTrigger asChild>
								<div
									data-fleet-row-project=""
									className="relative mr-1.5 ml-0.5 flex shrink-0 items-center"
								>
									<ProjectThumbnail
										projectName={
											pinnedContext.projectName ??
											t({
												message: "Session",
											})
										}
										iconUrl={pinnedContext.projectIconUrl}
										className="size-3.5 text-[8px]"
									/>
									<FleetPriorityMark name={name || branch} />
								</div>
							</TooltipTrigger>
							<TooltipContent side="top" align="start">
								{pinnedContext.projectName ??
									t({
										message: "Session",
									})}
							</TooltipContent>
						</Tooltip>
					)}

					<div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1.5">
						{isRenaming ? (
							<div className="flex min-w-0 items-center gap-1">
								{renamePrefix && (
									<span className="shrink-0 text-[13px] leading-tight">
										{renamePrefix}
									</span>
								)}
								<RenameInput
									value={renameValue}
									onChange={onRenameValueChange}
									onSubmit={onSubmitRename}
									onCancel={onCancelRename}
									aria-label={t({ message: "Workspace name" })}
									className={cn(
										"h-5 w-full min-w-0 -ml-1 border-none bg-transparent px-1 py-0 text-[13px] leading-tight outline-none",
									)}
								/>
							</div>
						) : (
							<div className="flex min-w-0 items-center">
								<FleetRowName
									name={name || branch}
									prefix={
										pinnedContext
											? (pinnedContext.projectName ??
												t({
													message: "Session",
												}))
											: undefined
									}
									forceActive={isFocused}
									withoutMark={hangsMark}
									className={cn(
										"min-w-0 text-[13px] leading-tight transition-colors",
										isClean && "ml-0",
										isActive || isSelected
											? "text-foreground"
											: "text-foreground/80",
									)}
								/>
								{isSelected && (
									<span className="sr-only">
										<Trans>, selected</Trans>
									</span>
								)}
								{creator && isMine === false && (
									<AvatarStack
										people={[
											{
												id: creator.userId,
												name: creator.name,
												image: creator.image,
											},
										]}
										size={16}
										className="ml-1.5"
									/>
								)}
							</div>
						)}

						<div className="col-start-2 row-start-1 flex h-5 shrink-0 items-center gap-2">
							{creationStatusText ? (
								<span className="text-[11px] text-muted-foreground">
									{creationStatusText}
								</span>
							) : (
								<DashboardSidebarWorkspaceQueuedBadge
									workspaceId={workspace.id}
								/>
							)}
							{/* Fleet: a dot stays put on hover, so the buttons come before it. */}
							<div className="flex items-center empty:hidden">
								{!isPending && !isSelected && (
									<div className="hidden items-center justify-end gap-1.5 group-hover:flex group-[:focus-within:not(:focus:not(:focus-visible))]:flex">
										{shortcutLabel && (
											<span className="mr-1 shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground">
												{shortcutLabel}
											</span>
										)}
										<Tooltip delayDuration={300}>
											<TooltipTrigger asChild>
												<button
													type="button"
													onClick={(event) => {
														event.stopPropagation();
														onCloseWorkspaceClick();
													}}
													onKeyDown={(event) => {
														if (
															event.key === "Enter" ||
															event.key === " " ||
															event.key === "Spacebar"
														) {
															event.stopPropagation();
														}
													}}
													className={cn(
														"flex size-5 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground",
														FLEET_ARCHIVE_PLACE,
													)}
													aria-label={closeLabel}
												>
													<LuArchive className="size-3.5" />
												</button>
											</TooltipTrigger>
											<TooltipContent side="top">
												<HotkeyLabel
													label={closeLabel}
													id={isActive ? "CLOSE_WORKSPACE" : undefined}
												/>
											</TooltipContent>
										</Tooltip>
									</div>
								)}
								{isClean ? (
									<span className="flex items-center gap-1 empty:hidden">
										<FleetRowTrouble
											workspace={workspace}
											status={workspaceStatus}
											hasMac={showsMac}
											isUnread={isUnread && asksForALook(rowStage)}
											isNew={isNew}
										/>
									</span>
								) : (
									showsNewDot && (
										<FleetRowTrouble
											workspace={workspace}
											status={null}
											hasMac
											isNew
										/>
									)
								)}
							</div>
							{ports.length > 0 && (
								<DashboardSidebarRowEventBoundary>
									<DashboardSidebarPortsChip ports={ports} />
								</DashboardSidebarRowEventBoundary>
							)}
							{isClean ? (
								<span className="flex items-center gap-1.5">
									<FleetRowEnd
										time={
											<FleetRowTimeColumn
												name={name || branch}
												isColumn
												isNameBright={isActive || isSelected}
											/>
										}
										stage={
											showsCheck && !showsMac ? (
												check
											) : (
												<FleetRowStage
													name={name || branch}
													givesWay={!isSelected && !showsMac}
												/>
											)
										}
									/>
								</span>
							) : (
								<FleetRowTimeColumn
									name={name || branch}
									isNameBright={isActive || isSelected}
								/>
							)}
							{showsMac &&
								(showsCheck ? (
									check
								) : (
									<FleetMacColumn
										workspace={workspace}
										givesWay={!isSelected}
									/>
								))}
							{!isClean && (
								<span
									className={cn(
										"flex min-w-[11px] shrink-0 items-center justify-end gap-1",
										showsNewDot && FLEET_NEW_DOT_END,
										!isPending && !isSelected && FLEET_BUTTONS_HIDE_TYPE,
									)}
								>
									<FleetTypeMark workspace={workspace} />
									{/* Fleet: the Mac is the last thing in its row, and the archive button covers it. */}
									<FleetMacMark
										hostId={workspace.hostId}
										hostType={hostType}
										hostIsOnline={hostIsOnline}
									/>
									{isCloudWorkspace && isActive ? (
										<DashboardSidebarOpenCloudHostGlyph
											workspaceId={workspace.id}
										/>
									) : (
										<DashboardSidebarWorkspaceHostGlyph
											hostAppearance={workspace.hostAppearance}
											hostType={hostType}
											hostIsOnline={hostIsOnline}
											pressure={boxPressure?.level ?? null}
											cloudState={sandboxStatus === "asleep" ? "asleep" : "on"}
										/>
									)}
								</span>
							)}
						</div>
						{isDetailed && isClean && rowStage && (
							<FleetRowSaid
								workspace={workspace}
								stage={rowStage}
								isChoosing={workspaceStatus === "permission"}
								isNameBright={isActive || isSelected}
							/>
						)}
					</div>
				</div>
				{!isPending && (
					<DashboardSidebarWorkspaceChips
						workspaceId={workspace.id}
						isInSection={isInSection}
						indentation={resolvedIndentation}
						onClick={onWorkspaceChipsClick}
					/>
				)}
			</div>
		);
	},
);
