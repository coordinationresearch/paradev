import { cn } from "@superset/ui/utils";

export type KeyTone = "plain" | "onBlue" | "main";

const TONES: Record<KeyTone, string> = {
	plain: "border-current/30 bg-current/6 text-current/80",
	onBlue: "border-white/20 bg-white/18 text-white",
	main: "border-transparent bg-primary text-primary-foreground",
};

export function KeyCap({ cap, tone }: { cap: string; tone: KeyTone }) {
	return (
		<kbd
			className={cn(
				"box-border h-[15px] flex-none whitespace-nowrap rounded-[4px] border text-center font-sans font-semibold",
				cap.length > 1 ? "px-1 text-[8px]" : "w-[15px] text-[10px]",
				// After the size, since a size drops the line height before it.
				"leading-[13px]",
				TONES[tone],
			)}
		>
			{cap === "↩" ? (
				// The last character keeps ↩ from drawing as an emoji.
				<span className="inline-block translate-y-px">{"↩\uFE0E"}</span>
			) : (
				cap
			)}
		</kbd>
	);
}
