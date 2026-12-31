import { cn } from "@superset/ui/utils";
import type { TileView } from "../../../../utils/tileViews";

const KINDS = [
	["chat", "Chat"],
	["page", "Page"],
	["site", "Site"],
] as const;

/** Chat, Page or Site. A second press on Page or Site goes to the next one. */
export function TileViewSwitch({
	views,
	view,
	onShow,
}: {
	views: readonly TileView[];
	view: TileView;
	onShow: (key: string) => void;
}) {
	if (views.length < 2) return null;
	return (
		<div className="no-drag flex shrink-0 items-center gap-px">
			{KINDS.map(([kind, label]) => {
				const ofKind = views.filter((other) => other.kind === kind);
				const isShown = view.kind === kind;
				const index = ofKind.findIndex((other) => other.key === view.key);
				const next = ofKind[(index + 1) % ofKind.length];
				if (!next) return null;
				return (
					<button
						key={kind}
						type="button"
						aria-pressed={isShown}
						title={next.kind === "chat" ? undefined : next.title}
						onClick={() => onShow(next.key)}
						className={cn(
							"rounded px-1.5 py-0.5 font-medium text-[10px] uppercase tracking-wide outline-none transition-colors focus-visible:ring-1 focus-visible:ring-ring",
							isShown
								? "bg-secondary text-foreground"
								: "text-muted-foreground/60 hover:text-foreground",
						)}
					>
						{label}
						{ofKind.length > 1 && (
							<>
								{" "}
								<span className="tabular-nums">
									{isShown ? `${index + 1}/${ofKind.length}` : ofKind.length}
								</span>
							</>
						)}
					</button>
				);
			})}
		</div>
	);
}
