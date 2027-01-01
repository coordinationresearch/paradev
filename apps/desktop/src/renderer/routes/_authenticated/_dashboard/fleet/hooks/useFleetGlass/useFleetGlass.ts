import { useLayoutEffect, useSyncExternalStore } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { useResolvedTheme } from "renderer/stores/theme";
import { useFleetSettings } from "../../utils/fleetSettings";

function useMedia(query: MediaQueryList): boolean {
	return useSyncExternalStore(
		(onChange) => {
			query.addEventListener("change", onChange);
			return () => query.removeEventListener("change", onChange);
		},
		() => query.matches,
	);
}

const darkSystem = window.matchMedia("(prefers-color-scheme: dark)");
const lessClear = window.matchMedia("(prefers-reduced-transparency: reduce)");

/**
 * Lets the window's sidebar glass show through while the caller is mounted, as
 * much as the Translucency setting says (globals.css, `data-fleet-glass`), as
 * the app does. macOS draws the glass light or
 * dark by the system's setting, so under a theme of the other kind the app
 * stays solid: its words would be unreadable.
 */
export function useFleetGlass(): void {
	const { data: platform } = electronTrpc.window.getPlatform.useQuery();
	const { type } = useResolvedTheme();
	const isDark = useMedia(darkSystem);
	const isSolid = useMedia(lessClear);
	const translucency = useFleetSettings((state) => state.translucency);
	const isGlass =
		platform === "darwin" &&
		(type === "dark") === isDark &&
		!isSolid &&
		translucency !== "off";
	useLayoutEffect(() => {
		if (!isGlass) return;
		document.documentElement.dataset.fleetGlass = translucency;
		return () => {
			delete document.documentElement.dataset.fleetGlass;
		};
	}, [isGlass, translucency]);
}
