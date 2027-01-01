import { useSyncExternalStore } from "react";

const root = document.documentElement;

const subscribe = (onChange: () => void) => {
	const observer = new MutationObserver(onChange);
	observer.observe(root, { attributeFilter: ["data-fleet-glass", "class"] });
	return () => observer.disconnect();
};

const read = () => {
	if (root.dataset.fleetGlass !== "max") return null;
	return root.classList.contains("light") ? "light" : "dark";
};

/** The glass's theme while the open screen is glass (`useFleetGlass`); null while it's solid. */
export const useMaxGlassTheme = (): "dark" | "light" | null =>
	useSyncExternalStore(subscribe, read);
