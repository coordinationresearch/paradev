import type { RendererContext } from "@superset/panes";
import { cn } from "@superset/ui/utils";
import {
	type ClipboardEvent,
	type ReactNode,
	useCallback,
	useEffect,
	useState,
	useSyncExternalStore,
} from "react";
import { savedCopies } from "renderer/lib/terminal/saved-copies-files";
import { terminalRuntimeRegistry } from "renderer/lib/terminal/terminal-runtime-registry";
import { describeKeys } from "renderer/lib/terminal/terminal-typed-keys";
import { TerminalAgentAutoResume } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/TerminalPane/components/TerminalAgentAutoResume";
import type {
	PaneViewerData,
	TerminalPaneData,
} from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import { useHostWorkspacesSelector } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { heldHosts } from "../../hooks/heldHosts";
import { liveTerminals } from "../../hooks/liveTerminals";
import { wasOpenedWith } from "../../hooks/openedPanes";
import { savedCopiesOn } from "../../hooks/savedCopiesOn";
import { useFleetHost } from "../../hooks/useFleetHost";
import { usePaneLink } from "../../hooks/usePaneLink";
import { useRememberReturn } from "../../hooks/useRememberReturn";
import { useSavedCopy } from "../../hooks/useSavedCopy";
import { heldPollMs, paneHold, type Reading } from "../../utils/deadPanes";
import { keptChats } from "../../utils/keptChats";
import { notConnectedToast } from "../../utils/notConnectedToast";
import { paneLinks } from "../../utils/paneLinks";
import { shownIn, useIsChatView } from "../../utils/terminalView";
import { useHasSessionHead } from "../FleetSessionHead";
import { PaneNotice } from "../PaneNotice";
import { SavedCopyLabel } from "../SavedCopyLabel";
import { UnsentKeysNotice } from "../UnsentKeysNotice";
import { boxAfterMs } from "./boxAfterMs";
import { PaneMessageBox } from "./components/PaneMessageBox";
import { HeldPaneProvider } from "./heldPane";
import { useMessageBox } from "./useMessageBox";
import { warmTerminal } from "./warmTerminal";

/**
 * Q3: whether a held pane whose agent died still runs ParaDev's own
 * `claude --resume`. Off: the held pane stays quiet and Fleet decides.
 */
export const HELD_PANES_RESUME_AGENTS = false;

const NO_READINGS: readonly Reading[] = [];

/** Terminals a FleetLivePane let attach in this window (see warmTerminal). */
const attachedHere = new Set<string>();

/**
 * The hold around `TerminalPane`: a pane from the saved layout
 * attaches only once a reading taken after it mounted lists its terminal,
 * since attaching a lost one makes the host start a fresh shell under the
 * old id. Once attached it stays attached. A held pane shows the terminal's
 * saved copy, when it has one, in the terminal that later attaches.
 */
export function FleetLivePane({
	ctx,
	workspaceId,
	children,
}: {
	ctx: RendererContext<PaneViewerData>;
	workspaceId: string;
	children: ReactNode;
}) {
	const { terminalId } = ctx.pane.data as TerminalPaneData;
	const [mountedAt] = useState(() => Date.now());
	const [saved] = useState(() => wasOpenedWith(ctx.store, ctx.pane.id));
	const [warm] = useState(() =>
		warmTerminal(terminalId, attachedHere, (id) =>
			terminalRuntimeRegistry.has(id),
		),
	);
	const hostId = useHostWorkspacesSelector(
		(value) => value.findWorkspace(workspaceId)?.hostId ?? null,
	);
	const hostUrl = useHostWorkspacesSelector((value) =>
		hostId ? value.cache.resolveHostUrl(hostId) : null,
	);
	// Background readings skip cloud hosts (useHostReadings).
	const covered = useHostWorkspacesSelector((value) =>
		hostId ? !value.cache.isSandboxHost(hostId) : false,
	);
	const host = useFleetHost(hostId ?? "");
	const readings = useSyncExternalStore(liveTerminals.subscribe, () =>
		hostId ? liveTerminals.readings(hostId) : NO_READINGS,
	);
	const hold = paneHold({ terminalId, saved, warm, mountedAt, readings });
	// Once attached it stays attached. After a daemon restart the transport
	// reconnects and the host respawns a shell: a bounded risk the plan accepts,
	// since that shell is idle and Fleet's tidy ends idle shells.
	const [attached, setAttached] = useState(hold === "attach");
	if (hold === "attach" && !attached) setAttached(true);
	useEffect(() => {
		if (attached) attachedHere.add(terminalId);
	}, [attached, terminalId]);

	// Until a reading since the mount comes; after that the background readings
	// take over, except on a host they don't cover.
	const pollMs = heldPollMs({ attached, hold, covered });
	useEffect(() => {
		if (pollMs === null || !hostId || !hostUrl) return;
		return heldHosts.wait(hostId, hostUrl, {
			since: mountedAt,
			everyMs: pollMs,
		});
	}, [pollMs, hostId, hostUrl, mountedAt]);

	const copiesOn = useSyncExternalStore(
		savedCopiesOn.subscribe,
		savedCopiesOn.current,
	);
	const copyState = useSavedCopy(terminalId, saved);
	useEffect(() => {
		if (hostId) savedCopies.setOwner(terminalId, hostId, workspaceId);
	}, [terminalId, hostId, workspaceId]);
	const onCopyChange = useCallback(
		(listener: () => void) =>
			terminalRuntimeRegistry.onSavedCopyChange(
				terminalId,
				listener,
				ctx.pane.id,
			),
		[terminalId, ctx.pane.id],
	);
	const copy = useSyncExternalStore(onCopyChange, () =>
		terminalRuntimeRegistry.getSavedCopy(terminalId, ctx.pane.id),
	);
	const unsent = useSyncExternalStore(onCopyChange, () =>
		terminalRuntimeRegistry.getUnsentKeys(terminalId, ctx.pane.id),
	);
	const resolveUnsent = (choice: "send" | "discard") =>
		terminalRuntimeRegistry.resolveUnsentKeys(terminalId, choice, ctx.pane.id);
	useRememberReturn(workspaceId, terminalId, ctx.pane.id);
	const hostName = host?.name ?? null;
	const hasHead = useHasSessionHead(ctx.pane.id);
	const isEnded = !attached && hold === "ended";
	const isInPill = usePaneLink({
		workspaceId,
		terminalId,
		paneId: ctx.pane.id,
		copy,
		attached,
		hasPill: covered && !isEnded,
		mountedAt,
	});
	const isOneOfSeveral = useSyncExternalStore(
		paneLinks.subscribe,
		() => (paneLinks.of(workspaceId)?.copies ?? 0) > 1,
	);
	const showsOwnAge = isOneOfSeveral || !isInPill;
	const endedNotice = isEnded && (
		<PaneNotice data-saved-copy="ended" label="This session ended" />
	);
	const showsTerminal =
		copyState !== "loading" &&
		(attached || (copyState === "copy" && copiesOn === true));
	const isConnected = useSyncExternalStore(
		liveTerminals.subscribe,
		() => hostId !== null && liveTerminals.connectedAt(hostId) !== null,
	);
	const isChatView = useIsChatView(shownIn(ctx.pane.id, terminalId));
	const watchChat = useCallback(
		(watcher: () => void) => keptChats.watch(terminalId, watcher),
		[terminalId],
	);
	const isChatKept = useSyncExternalStore(watchChat, () =>
		Boolean(keptChats.get(terminalId)),
	);
	const { capture, hasWaited, ...messages } = useMessageBox({
		terminalId,
		paneId: ctx.pane.id,
		workspaceId,
		hostId,
		copy,
		attached,
		canWait: covered && (attached || hold !== "ended"),
		showsTerminal,
		afterMs: boxAfterMs({ isConnected, showsChat: isChatView && isChatKept }),
	});

	const isBrief =
		isConnected && hold === "waiting" && !hasWaited && !messages.box;
	const heldFor = isBrief ? "brief" : "long";

	// Blank for the moment it takes to read the copy, which the terminal must
	// hold before it attaches.
	if (copyState === "loading") return null;
	if (showsTerminal) {
		const onPasteCapture = (event: ClipboardEvent) => {
			const { files } = event.clipboardData;
			if (copy && files.length > 0 && !event.clipboardData.getData("text")) {
				event.preventDefault();
				event.stopPropagation();
				notConnectedToast(hostName);
				return;
			}
			capture.onPasteCapture(event);
		};
		return (
			<HeldPaneProvider value={attached ? null : heldFor}>
				<div
					className="relative flex h-full w-full flex-col"
					{...capture}
					onPasteCapture={onPasteCapture}
				>
					<PaneMessageBox hostName={hostName} {...messages}>
						<div className="relative min-h-0 flex-1">
							{children}
							<div className="pointer-events-none absolute top-1.5 right-3 z-10 flex max-w-[calc(100%-1.5rem)] flex-col items-end gap-1">
								{copy && !isEnded && (
									<SavedCopyLabel
										savedAt={showsOwnAge ? copy.savedAt : null}
										hostName={hostName}
										typed={copy.typed && describeKeys(copy.typed)}
										typedCut={copy.typed?.cut}
									/>
								)}
							</div>
							<div
								className={cn(
									"pointer-events-none absolute inset-x-0 z-10 flex flex-col items-center gap-2 px-3",
									hasHead ? "top-24" : "top-10",
								)}
							>
								{endedNotice}
								{unsent && (
									<UnsentKeysNotice
										keys={describeKeys(unsent.keys)}
										reason={unsent.reason}
										canSend={copy === null}
										onSend={() => resolveUnsent("send")}
										onDiscard={() => resolveUnsent("discard")}
									/>
								)}
							</div>
						</div>
					</PaneMessageBox>
				</div>
			</HeldPaneProvider>
		);
	}
	// Blank until main says whether the copy may show.
	if (copyState === "copy" && copiesOn === null) return null;
	return (
		<div className="relative flex h-full w-full flex-col items-center px-3 pt-10">
			{endedNotice}
			{!covered && !isEnded && (
				<PaneNotice label="Waiting for the cloud workspace…" />
			)}
			{HELD_PANES_RESUME_AGENTS && hold === "ended" && (
				<TerminalAgentAutoResume
					workspaceId={workspaceId}
					terminalId={terminalId}
					connectionState="closed"
					ctx={ctx}
				/>
			)}
		</div>
	);
}
