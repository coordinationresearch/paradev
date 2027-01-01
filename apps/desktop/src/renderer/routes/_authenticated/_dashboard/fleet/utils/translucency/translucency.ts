/** The app's five steps (its ADR 0843), solid to everything glass. globals.css has what each one shows. */
export const TRANSLUCENCIES = ["off", "low", "medium", "high", "max"] as const;
export type Translucency = (typeof TRANSLUCENCIES)[number];

export const TRANSLUCENCY_NAMES: Readonly<Record<Translucency, string>> = {
	off: "Off",
	low: "Low",
	medium: "Medium",
	high: "High",
	max: "Max",
};
