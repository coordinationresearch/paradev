import { useLayoutEffect } from "react";
import { useFleetSettings } from "../../utils/fleetSettings";

/** Gives the sidebar's rows the height picked in Settings, Fleet (globals.css, `data-fleet-rows`). */
export function useFleetRows(): void {
	const rowHeight = useFleetSettings((state) => state.rowHeight);
	useLayoutEffect(() => {
		document.documentElement.dataset.fleetRows = rowHeight;
		return () => {
			delete document.documentElement.dataset.fleetRows;
		};
	}, [rowHeight]);
}
