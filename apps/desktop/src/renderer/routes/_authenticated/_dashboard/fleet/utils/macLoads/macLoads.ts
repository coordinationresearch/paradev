import type { FleetLoad, LoadLevel } from "main/lib/fleet-loads";
import { create } from "zustand";

/** The other Macs' loads, by host ID; a Mac Fleet can't read has none. */
export const useMacLoadsStore = create<{
	loads: ReadonlyMap<string, FleetLoad>;
	setLoads: (loads: readonly FleetLoad[]) => void;
}>((set) => ({
	loads: new Map(),
	setLoads: (loads) =>
		set((state) => ({
			loads: new Map(
				loads.map((load) => {
					const last = state.loads.get(load.hostId);
					const same =
						last?.perCore === load.perCore && last.level === load.level;
					return [load.hostId, same ? last : load];
				}),
			),
		})),
}));

/** One Mac's load. A row redraws only when its own Mac's changes. */
export function useMacLoad(hostId: string): FleetLoad | null {
	return useMacLoadsStore((state) => state.loads.get(hostId) ?? null);
}

const LOOKS: Record<LoadLevel, { word: string; className: string }> = {
	ok: { word: "", className: "text-muted-foreground opacity-50" },
	busy: { word: "busy, ", className: "text-amber-500 opacity-90" },
	overloaded: { word: "overloaded, ", className: "text-red-500 opacity-90" },
};
const FAINT = "text-muted-foreground opacity-25";

/** How a Mac's icon looks and reads. Only a Mac that answers shows its load. */
export function macLook({
	name,
	online,
	gone = false,
	load,
}: {
	name: string;
	online: boolean | null;
	/** Offline for certain, and not only slow to answer. */
	gone?: boolean;
	load: FleetLoad | null;
}): { title: string; className: string; unknown?: boolean } {
	if (online === false && gone) {
		return {
			title: `${name} is offline`,
			className: LOOKS.overloaded.className,
		};
	}
	if (online === false) {
		return { title: `${name}, not answering`, className: FAINT };
	}
	if (online === null) {
		return { title: `${name}, not known if it answers`, className: FAINT };
	}
	if (!load) {
		return {
			title: `${name}, load not known`,
			className: LOOKS.ok.className,
			unknown: true,
		};
	}
	const { word, className } = LOOKS[load.level];
	return {
		title: `${name}, ${word}load ${load.perCore.toFixed(1)} per core`,
		className,
	};
}
