import { Zap } from "lucide-react";

/** Which of Fleet's jobs wrote the message under it, as an automation's name is shown. */
export function StartedByLabel({ name }: { name: string }) {
	return (
		<span className="flex max-w-full items-center gap-1.5 self-end py-1 font-sans text-foreground/50 text-sm">
			<Zap aria-hidden className="size-3.5 shrink-0" />
			<span className="min-w-0 truncate">{name}</span>
		</span>
	);
}
