/** How tall the sidebar's rows are. globals.css has each one's sizes (`data-fleet-rows`). */
export const ROW_HEIGHTS = ["compact", "normal", "detailed"] as const;
export type RowHeight = (typeof ROW_HEIGHTS)[number];

export const ROW_HEIGHT_NAMES: Readonly<Record<RowHeight, string>> = {
	compact: "Compact",
	normal: "Normal",
	detailed: "Detailed",
};

/** `--fleet-heading` in px, which the pinned headers stack by. */
export const HEADING_HEIGHTS: Readonly<Record<RowHeight, number>> = {
	compact: 22,
	normal: 28,
	detailed: 30,
};
