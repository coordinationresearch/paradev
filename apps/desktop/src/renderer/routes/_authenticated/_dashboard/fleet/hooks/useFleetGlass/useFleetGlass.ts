import { useLayoutEffect, useSyncExternalStore } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { useResolvedTheme } from "renderer/stores/theme";

const darkSystem = window.matchMedia("(prefers-color-scheme: dark)");
const subscribe = (onChange: () => void) => {
	darkSystem.addEventListener("change", onChange);
	return () => darkSystem.removeEventListener("change", onChange);
};
const isSystemDark = () => darkSystem.matches;

/**
 * Lets the window's sidebar glass show through the sidebar while the caller is
 * mounted (globals.css, `data-fleet-glass`).
 * macOS draws the glass light or dark by the system's setting, so
 * under a theme of the other kind the sidebar stays solid: its names would be
 * unreadable.
 */
export function useFleetGlass(): void {
	const { data: platform } = electronTrpc.window.getPlatform.useQuery();
	const { type } = useResolvedTheme();
	const isDark = useSyncExternalStore(subscribe, isSystemDark);
	const isGlass = platform === "darwin" && (type === "dark") === isDark;
	useLayoutEffect(() => {
		if (!isGlass) return;
		document.documentElement.dataset.fleetGlass = "";
		return () => {
			delete document.documentElement.dataset.fleetGlass;
		};
	}, [isGlass]);
}
