import { create } from "zustand";
import { persist } from "zustand/middleware";

/** The localStorage key: what the user chose in Settings, Fleet. Bound: one object of switches. */
export const FLEET_SETTINGS_KEY = "fleet-settings-v1";

interface FleetSettingsState {
	/** Each session row ends in the Mac it runs on, so remote ones stand out on bad wifi. */
	showsMacs: boolean;
	setShowsMacs: (showsMacs: boolean) => void;
}

/** The switches in Settings, Fleet. Kept on this Mac. */
export const useFleetSettings = create<FleetSettingsState>()(
	persist(
		(set) => ({
			showsMacs: false,
			setShowsMacs: (showsMacs) => set({ showsMacs }),
		}),
		{ name: FLEET_SETTINGS_KEY, version: 1 },
	),
);
