import "@xterm/xterm/css/xterm.css";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { useTerminalAppearance } from "renderer/hooks/useTerminalAppearance";
import { terminalQueryColors } from "renderer/lib/terminal/terminal-query-colors";
import { terminalRuntimeRegistry } from "renderer/lib/terminal/terminal-runtime-registry";
import { useFleetTerminalWsUrl } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useFleetTerminalWsUrl";
import { useTheme } from "renderer/stores/theme";
import { resolveTerminalThemeType } from "renderer/stores/theme/utils";

/** The tile's own view of a terminal, apart from the workspace page's pane. */
function tileInstanceId(terminalId: string): string {
	return `fleet:${terminalId}`;
}

export function focusTileTerminal(terminalId: string): void {
	terminalRuntimeRegistry
		.getTerminal(terminalId, tileInstanceId(terminalId))
		?.focus();
}

/**
 * The part of TerminalPane that shows a live terminal, without the pane around
 * it. It only ever detaches: the session belongs to its workspace.
 */
export function TileTerminal({
	workspaceId,
	terminalId,
}: {
	workspaceId: string;
	terminalId: string;
}) {
	const instanceId = tileInstanceId(terminalId);
	const containerRef = useRef<HTMLDivElement | null>(null);

	const appearance = useTerminalAppearance();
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
		return () => terminalRuntimeRegistry.detach(terminalId, instanceId);
	}, [terminalId, instanceId]);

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

	const subscribe = useCallback(
		(callback: () => void) =>
			terminalRuntimeRegistry.onStateChange(terminalId, callback, instanceId),
		[terminalId, instanceId],
	);
	const connection = useSyncExternalStore(subscribe, () =>
		terminalRuntimeRegistry.getConnectionState(terminalId, instanceId),
	);

	return (
		<div className="relative h-full w-full p-1.5">
			<div
				ref={containerRef}
				className="ph-no-capture h-full w-full"
				style={{ backgroundColor: appearance.background }}
			/>
			{connection === "open" ? null : (
				<span className="pointer-events-none absolute right-2 bottom-2 rounded bg-muted px-1.5 py-0.5 text-muted-foreground text-xs">
					Connecting…
				</span>
			)}
		</div>
	);
}
