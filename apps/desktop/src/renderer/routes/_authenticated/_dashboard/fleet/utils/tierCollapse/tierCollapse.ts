import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CleanStage } from "../cleanChoices";

export type FleetTier = "inactive" | "hidden" | "priority" | "recent" | "queue";
/** A heading of One list. */
type KindTier = `kind-${CleanStage}`;

interface TierCollapseState {
	collapsed: Record<FleetTier, boolean> & Partial<Record<KindTier, boolean>>;
	toggle: (tier: FleetTier | KindTier) => void;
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
