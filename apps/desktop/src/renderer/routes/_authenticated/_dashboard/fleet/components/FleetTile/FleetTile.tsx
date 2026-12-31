import { cn } from "@superset/ui/utils";
import {
	useCallback,
	useEffect,
	useEffectEvent,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";
import type { HostWorkspaceItem } from "renderer/hooks/host-workspaces/useHostWorkspaces";
import { ConnectionPill } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/components/HostConnectionPill/components/ConnectionPill";
import { useRemoteHostStatus } from "renderer/routes/_authenticated/_dashboard/workspace/hooks/useRemoteHostStatus";
import { WorkspaceProvider } from "renderer/routes/_authenticated/_dashboard/workspace/providers/WorkspaceProvider";
import { useFleetProjectName } from "../../hooks/useFleetProjectName";
import { useGridAnswer } from "../../hooks/useGridAnswer";
import { useGridCard } from "../../hooks/useGridCard";
import { useTileViews } from "../../hooks/useTileViews";
import { MAX_PINS, useGridPinsStore } from "../../utils/gridPins";
import {
	offlineDetail,
	offlineLabel,
	useMacAnswering,
} from "../../utils/macLoads";
import type { QueueItem } from "../../utils/queue";
import { useTileChoicesStore } from "../../utils/tileChoices";
import { focusTile } from "../../utils/tileFocus";
import { flippedView, steppedView } from "../../utils/tileViews";
import { TileAsk } from "./components/TileAsk";
import { TileBar } from "./components/TileBar";
import { TileBody } from "./components/TileBody";
import { TileNote } from "./components/TileNote";
import { TilePinButton } from "./components/TilePinButton";
import { TileViewSwitch } from "./components/TileViewSwitch";
import "./FleetTile.css";

/** What the grid's keys do to a session on it. */
export interface TileHandle {
	/** Sends its recommendation. False when there's none to send. */
	answer: () => boolean;
	open: () => void;
	/** The big session's, for what stands beside its chat. */
	step?: (step: 1 | -1) => void;
	flip?: () => void;
}

const SLOT = 0;

/** When the session's Mac stopped answering, or null while it answers. */
function useUnreachableSince(reachable: boolean): number | null {
	const [since, setSince] = useState<number | null>(null);
	useEffect(() => setSince(reachable ? null : Date.now()), [reachable]);
	return since;
}

/** The big session: its name in the window's top row, its live chat and answer, and its page beside them. */
export function FleetTile({
	item,
	workspace,
	hostName,
	isShown,
	bar,
	onOpen,
	onHandle,
}: {
	item: QueueItem;
	workspace: HostWorkspaceItem;
	hostName: string;
	/** False while it loads behind the big session, to come in at once. */
	isShown: boolean;
	/** The top row's part over this session. */
	bar: HTMLElement | null | undefined;
	/** Opens the session full size on what it shows here. */
	onOpen: (
		workspaceId: string,
		terminalId: string | null,
		viewKey: string,
	) => void;
	onHandle: (workspaceId: string, handle: TileHandle) => () => void;
}) {
	const workspaceId = item.id;
	const host = useRemoteHostStatus(workspace);
	const projectName = useFleetProjectName(workspace.projectId);
	const unreachable = useUnreachableSince(item.reachable);
	const { card, said } = useGridCard(item, workspace);
	const answer = useGridAnswer(item, card, said);
	const isMacAnswering = useMacAnswering(workspace.hostId);
	const { views, view, choose } = useTileViews(workspaceId, item.stage);
	const terminalId = useRef<string | null>(null);
	const onTerminal = useCallback((id: string | null) => {
		terminalId.current = id;
	}, []);

	const pins = useGridPinsStore((state) => state.pins);
	const isPinned = pins[SLOT]?.workspaceId === workspaceId;
	const canPin = pins.filter((pin) => pin !== null).length < MAX_PINS;
	const togglePin = () => {
		const { pin, unpin } = useGridPinsStore.getState();
		if (isPinned) {
			choose(view.key);
			unpin(SLOT);
		} else {
			pin(SLOT, { workspaceId, view: view.key });
		}
	};

	const show = useCallback(
		(key: string) => {
			// First what it shows now, so a flip comes back to it.
			choose(view.key);
			choose(key);
			focusTile(workspaceId);
		},
		[choose, workspaceId, view.key],
	);
	/** What the user's in stays on screen when the session's stage changes. */
	const keepView = () => choose(view.key);
	const open = useCallback(
		() => onOpen(workspaceId, terminalId.current, view.key),
		[onOpen, workspaceId, view.key],
	);
	const answerNow = useEffectEvent(() => answer.answer());
	useEffect(() => {
		if (!isShown) return;
		return onHandle(workspaceId, {
			answer: () => answerNow(),
			step: (step) => show(steppedView(views, view.key, step).key),
			flip: () => {
				const last = useTileChoicesStore.getState().lastBeside[workspaceId];
				show(flippedView(views, view.key, last ?? null).key);
			},
			open,
		});
	}, [isShown, onHandle, workspaceId, views, view.key, show, open]);

	return (
		<section
			data-fleet-workspace={workspaceId}
			data-fleet-view={view.key}
			tabIndex={-1}
			aria-label={item.title}
			onFocus={keepView}
			className={cn(
				"flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-[var(--fleet-inner-ground)] outline-none",
				isShown && "fleet-tile-arrives",
			)}
		>
			{isShown &&
				bar &&
				createPortal(
					<TileBar
						item={item}
						name={workspace.name}
						projectName={projectName}
						onOpen={open}
					>
						<TileViewSwitch views={views} view={view} onShow={show} />
						<TilePinButton
							isPinned={isPinned}
							canPin={canPin}
							onToggle={togglePin}
						/>
					</TileBar>,
					bar,
				)}
			<div className="relative flex min-h-0 flex-1">
				<div
					className={cn(
						"flex min-h-0 min-w-0 flex-1",
						unreachable !== null && "opacity-40",
					)}
				>
					{host.status === "incompatible" ? (
						<TileNote>{hostName} is too old for this build</TileNote>
					) : (
						<WorkspaceProvider workspace={workspace}>
							<TileBody
								workspaceId={workspaceId}
								view={view}
								isShown={isShown}
								isReachable={item.reachable}
								onShow={show}
								onEngage={keepView}
								onTerminal={onTerminal}
							>
								<TileAsk card={card} answer={answer} />
							</TileBody>
						</WorkspaceProvider>
					)}
				</div>
				{unreachable === null ? null : (
					<ConnectionPill
						className="top-3 px-2"
						label={offlineLabel(hostName, isMacAnswering)}
						detail={offlineDetail(hostName, isMacAnswering)}
						hostName={null}
						downSince={unreachable}
						dialing
						onRetry={null}
					/>
				)}
			</div>
		</section>
	);
}
