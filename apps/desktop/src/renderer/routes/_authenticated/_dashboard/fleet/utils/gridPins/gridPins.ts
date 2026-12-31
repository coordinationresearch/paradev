import { create } from "zustand";
import { persist } from "zustand/middleware";
import { SLOT_COUNT, type Slots } from "../assignSlots";
import { type Order, reorder } from "../gridOrder";

export interface GridPin {
	workspaceId: string;
	/** The key of the view the user pinned, or "" for the one its stage opens on. */
	view: string;
}
type Pins = readonly (GridPin | null)[];

/** One place always shows what needs the user next. */
export const MAX_PINS = SLOT_COUNT - 1;

/** Keeps a session on the grid. The same pins come back when no more fit. */
export function withPin(pins: Pins, slot: number, pin: GridPin): Pins {
	const others = pins.filter(
		(other) => other !== null && other.workspaceId !== pin.workspaceId,
	);
	if (others.length >= MAX_PINS || pins[slot]) return pins;
	return Array.from({ length: SLOT_COUNT }, (_, index) => {
		if (index === slot) return pin;
		const other = pins[index] ?? null;
		return other?.workspaceId === pin.workspaceId ? null : other;
	});
}

export const pinnedSlots = (pins: Pins): Slots =>
	Array.from(
		{ length: SLOT_COUNT },
		(_, slot) => pins[slot]?.workspaceId ?? null,
	);

interface GridPinsState {
	pins: Pins;
	pin: (slot: number, pin: GridPin) => void;
	unpin: (slot: number) => void;
	move: (order: Order) => void;
	/** The view of a pinned session follows what the user turns it to. */
	setView: (workspaceId: string, view: string) => void;
}

/** Kept across restarts, since an update restarts the app. */
export const useGridPinsStore = create<GridPinsState>()(
	persist(
		(set) => ({
			pins: [],
			pin: (slot, pin) =>
				set((state) => ({ pins: withPin(state.pins, slot, pin) })),
			unpin: (slot) =>
				set((state) => ({
					pins: state.pins.map((pin, index) => (index === slot ? null : pin)),
				})),
			move: (order) =>
				set(({ pins }) =>
					pins.some((pin) => pin !== null)
						? { pins: reorder(pins, order) }
						: {},
				),
			setView: (workspaceId, view) =>
				set((state) =>
					state.pins.some(
						(pin) => pin?.workspaceId === workspaceId && pin.view !== view,
					)
						? {
								pins: state.pins.map((pin) =>
									pin?.workspaceId === workspaceId ? { ...pin, view } : pin,
								),
							}
						: state,
				),
		}),
		{ name: "fleet-grid-pins-v1", version: 1 },
	),
);
