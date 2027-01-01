import "@xterm/xterm/css/xterm.css";
import {
	useCallback,
	useEffect,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { useDelayElapsed } from "renderer/hooks/useDelayElapsed";
import { useTerminalAppearance } from "renderer/hooks/useTerminalAppearance";
import { terminalQueryColors } from "renderer/lib/terminal/terminal-query-colors";
import { terminalRuntimeRegistry } from "renderer/lib/terminal/terminal-runtime-registry";
import {
	inputKind,
	onTerminalInput,
} from "renderer/lib/terminal/terminal-typed-keys";
import { useFleetHost } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useFleetHost";
import { useFleetTerminalWsUrl } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useFleetTerminalWsUrl";
import { useRememberReturn } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useRememberReturn";
import { ConnectionPill } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/components/HostConnectionPill/components/ConnectionPill";
import { useWorkspace } from "renderer/routes/_authenticated/_dashboard/workspace/providers/WorkspaceProvider";
import { useTheme } from "renderer/stores/theme";
import { resolveTerminalThemeType } from "renderer/stores/theme/utils";
import { useChatDraftsStore } from "../../../../utils/chatDrafts";
import { askPlace, useFleetAsksStore } from "../../../../utils/fleetAsks";

const SHOWS_AFTER_MS = 2_000;

/** The tile's own view of a terminal, apart from the workspace page's pane. */
function tileInstanceId(terminalId: string): string {
	return `fleet:${terminalId}`;
}

/**
 * The part of TerminalPane that shows a live terminal, without the pane around
 * it. It only ever detaches: the session belongs to its workspace.
 */
export function TileTerminal({
	workspaceId,
	terminalId,
	hasPill = true,
}: {
	workspaceId: string;
	terminalId: string;
	/** False when what's around it says that its Mac doesn't answer. */
	hasPill?: boolean;
}) {
	const { hostId } = useWorkspace().workspace;
	const hostName = useFleetHost(hostId)?.name ?? "Its Mac";
	const instanceId = tileInstanceId(terminalId);
	const containerRef = useRef<HTMLDivElement | null>(null);

	const appearance = useTerminalAppearance({ clearsOnGlass: true });
	const appearanceRef = useRef(appearance);
	appearanceRef.current = appearance;

	const themeType = resolveTerminalThemeType({
		activeThemeType: useTheme()?.type,
	});
	const baseUrl = useFleetTerminalWsUrl(terminalId);
	const url = new URL(baseUrl);
	url.searchParams.set("workspaceId", workspaceId);
	url.searchParams.set("themeType", themeType);
	url.searchParams.set(
		"colors",
		JSON.stringify(terminalQueryColors(appearance.theme)),
	);
	const urlRef = useRef(url.toString());
	urlRef.current = url.toString();

	useEffect(() => {
		const container = containerRef.current;
		if (!container) return;
		terminalRuntimeRegistry.mount(
			terminalId,
			container,
			appearanceRef.current,
			instanceId,
			{ keepsCopy: false },
		);
		terminalRuntimeRegistry.connect(terminalId, urlRef.current, instanceId);
		const terminal = terminalRuntimeRegistry.getTerminal(
			terminalId,
			instanceId,
		);
		const input =
			terminal &&
			onTerminalInput(terminal, (data, isTyped) => {
				// On a full screen the wheel sends arrows, as if the user had typed them.
				if (window.event?.type === "wheel") return;
				if (inputKind(data, isTyped) !== "keys") return;
				useChatDraftsStore.getState().typed(workspaceId, terminalId, data);
				useFleetAsksStore
					.getState()
					.typed(askPlace(hostId, workspaceId, terminalId), data);
			});
		// The session came before its terminal was found, so its frame has the cursor.
		if (
			document.activeElement === container.closest("[data-fleet-workspace]")
		) {
			terminal?.focus();
		}
		return () => {
			input?.dispose();
			terminalRuntimeRegistry.detach(terminalId, instanceId);
		};
	}, [workspaceId, hostId, terminalId, instanceId]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: a new base URL re-dials; a theme change alone doesn't.
	useEffect(() => {
		terminalRuntimeRegistry.reconnect(terminalId, urlRef.current, instanceId);
	}, [terminalId, instanceId, baseUrl]);

	useEffect(() => {
		terminalRuntimeRegistry.updateAppearance(
			terminalId,
			appearance,
			instanceId,
		);
	}, [terminalId, instanceId, appearance]);

	useRememberReturn(workspaceId, terminalId, instanceId);

	const subscribe = useCallback(
		(callback: () => void) =>
			terminalRuntimeRegistry.onStateChange(terminalId, callback, instanceId),
		[terminalId, instanceId],
	);
	const connection = useSyncExternalStore(subscribe, () =>
		terminalRuntimeRegistry.getConnectionState(terminalId, instanceId),
	);

	const isTerminated = useSyncExternalStore(subscribe, () =>
		terminalRuntimeRegistry.isConnectionTerminated(terminalId, instanceId),
	);
	const isEnded = useSyncExternalStore(subscribe, () =>
		terminalRuntimeRegistry.isSessionEnded(terminalId, instanceId),
	);
	const isDown = connection !== "open" && !isEnded;
	const [downSince, setDownSince] = useState<number | null>(null);
	const [hasTyped, setHasTyped] = useState(false);
	useEffect(() => {
		setDownSince(isDown ? Date.now() : null);
		setHasTyped(false);
	}, [isDown]);
	const isLost = useDelayElapsed(isDown, SHOWS_AFTER_MS);

	return (
		<div
			className="relative h-full w-full p-2"
			style={{ backgroundColor: appearance.veil }}
		>
			<div
				ref={containerRef}
				// A tile keeps no keys for later, so it takes none and says so.
				onKeyDownCapture={(event) => {
					const types =
						event.key.length === 1 ||
						event.key === "Enter" ||
						event.key === "Backspace";
					if (!isLost || event.metaKey || !types) return;
					event.preventDefault();
					event.stopPropagation();
					setHasTyped(true);
				}}
				className="ph-no-capture h-full w-full"
				style={{ backgroundColor: appearance.background }}
			/>
			{hasPill && isLost && (
				<ConnectionPill
					className="top-3 px-2"
					label={
						hasTyped
							? "Not connected, so nothing was typed"
							: isTerminated
								? "Disconnected"
								: "Connecting…"
					}
					detail={`${hostName} doesn't answer yet. Open the session to write a message that waits for it.`}
					hostName={hostName}
					downSince={downSince}
					dialing={!isTerminated}
					onRetry={() =>
						terminalRuntimeRegistry.retryConnect(terminalId, instanceId)
					}
				/>
			)}
		</div>
	);
}
