import { create } from "zustand";
import { persist } from "zustand/middleware";

export type FleetTier =
	| "inactive"
	| "hidden"
	| "priority"
	| "recent"
	| "queue"
	| "next";

interface TierCollapseState {
	collapsed: Record<FleetTier, boolean>;
	toggle: (tier: FleetTier) => void;
}

/** All start open but Hidden. */
export const useTierCollapseStore = create<TierCollapseState>()(
	persist(
		(set) => ({
			collapsed: {
				inactive: false,
				hidden: true,
				priority: false,
				recent: false,
				queue: false,
				next: false,
			},
			toggle: (tier) =>
				set((state) => ({
					collapsed: { ...state.collapsed, [tier]: !state.collapsed[tier] },
				})),
		}),
		{
			name: "fleet-project-tiers-v1",
			// What the user stored before a tier existed has no key for it.
			merge: (stored, initial) => ({
				...initial,
				collapsed: {
					...initial.collapsed,
					...(stored as Partial<TierCollapseState> | undefined)?.collapsed,
				},
			}),
		},
	),
);
