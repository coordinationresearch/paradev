import { useLingui } from "@lingui/react/macro";
import type { RendererContext } from "@superset/panes";
import {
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
import { useSavedCopy } from "../../hooks/useSavedCopy";
import { heldPollMs, paneHold, type Reading } from "../../utils/deadPanes";
import { SavedCopyLabel } from "../SavedCopyLabel";
import { UnsentKeysNotice } from "../UnsentKeysNotice";
import { HeldPaneProvider } from "./heldPane";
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
	const { t } = useLingui();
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
	const hostName = host?.name ?? null;

	// Blank for the moment it takes to read the copy, which the terminal must
	// hold before it attaches.
	if (copyState === "loading") return null;
	if (attached || (copyState === "copy" && copiesOn)) {
		return (
			<HeldPaneProvider value={!attached}>
				<div className="relative h-full w-full">
					{children}
					<div className="pointer-events-none absolute top-1.5 right-3 z-10 flex max-w-[calc(100%-1.5rem)] flex-col items-end gap-1">
						{copy && (
							<SavedCopyLabel
								savedAt={copy.savedAt}
								state={!attached && hold === "ended" ? "ended" : copy.phase}
								hostName={hostName}
								typed={copy.typed && describeKeys(copy.typed)}
								typedCut={copy.typed?.cut}
							/>
						)}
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
			</HeldPaneProvider>
		);
	}
	// Blank until main says whether the copy may show.
	if (copyState === "copy" && copiesOn === null) return null;
	return (
		<div className="relative flex h-full w-full items-center justify-center text-sm text-muted-foreground">
			{hold === "ended"
				? t({ message: "This terminal ended." })
				: hostName
					? t({ message: `Waiting for ${hostName}…` })
					: t({ message: "Waiting for its Mac…" })}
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
