import { cn } from "@superset/ui/utils";
import type { ComponentProps } from "react";
import { KeyCap, type KeyTone } from "./components/KeyCap";

const CAPS = /F\d{1,2}|[A-Za-z][a-z]+|./gu;

/** A shortcut as the app draws it (`Keys` in its tip.tsx): a square cap for each key, and a bare dash in a range such as ⌘2–4. */
export function FleetKeys({
	keys,
	tone = "plain",
	className,
	...props
}: Omit<ComponentProps<"span">, "children"> & {
	keys: string;
	tone?: KeyTone;
}) {
	const caps = keys.replaceAll("\uFE0E", "").match(CAPS) ?? [];
	return (
		<span
			data-fleet-keys=""
			className={cn(
				"pointer-events-none inline-flex shrink-0 select-none items-center gap-0.5 text-muted-foreground",
				className,
			)}
			{...props}
		>
			{caps.map((cap, n) =>
				cap === "–" ? (
					<span key={cap} className="text-[10px] leading-[15px]">
						–
					</span>
				) : (
					// biome-ignore lint/suspicious/noArrayIndexKey: a chord's keys keep their places.
					<KeyCap key={n} cap={cap} tone={tone} />
				),
			)}
		</span>
	);
}
