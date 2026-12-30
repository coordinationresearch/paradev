const OPEN_PARTS = ["ready", "ask", "status", "history", "start"] as const;
type OpenPart = (typeof OPEN_PARTS)[number];

interface OpenTiming {
	via: "serve" | "calls";
	ok: boolean;
	ms: number;
	parts: Partial<Record<OpenPart, number>>;
}

const inMs = (ms: unknown) =>
	typeof ms === "number" && Number.isFinite(ms) ? `${Math.round(ms)} ms` : "?";

/** Built from fixed words and numbers, so no title, page or address gets in. */
export function openLine({ via, ok, ms, parts }: OpenTiming): string {
	const split = OPEN_PARTS.filter((part) => parts[part] !== undefined).map(
		(part) => `${part} ${inMs(parts[part])}`,
	);
	const path = via === "serve" ? "serve" : "calls";
	return `[fleet-pages] ${ok ? "opened" : "not opened"} by ${path} in ${inMs(ms)} (${split.join(", ")})`;
}

/** From the user's click on the tab to the page's `load`. `isAhead`: it loaded before the click. */
export function shownLine({
	ms,
	isAhead,
}: {
	ms: number;
	isAhead: boolean;
}): string {
	return `[fleet-pages] shown ${inMs(ms)} after the click, ${isAhead ? "loaded ahead" : "loaded then"}`;
}

export class OpenTimer {
	private readonly startedAt = performance.now();
	private lapAt = this.startedAt;
	private parts: OpenTiming["parts"] = {};
	private via: OpenTiming["via"] = "calls";

	/** The time since the last lap went to this part. */
	lap(part: OpenPart): void {
		const at = performance.now();
		this.parts[part] = at - this.lapAt;
		this.lapAt = at;
		if (part === "ask") this.via = "serve";
	}

	/** The process ended before it answered, so the per-call commands go on. */
	fallBack(): void {
		this.via = "calls";
	}

	line(ok: boolean): string {
		return openLine({
			via: this.via,
			ok,
			ms: performance.now() - this.startedAt,
			parts: this.parts,
		});
	}
}
