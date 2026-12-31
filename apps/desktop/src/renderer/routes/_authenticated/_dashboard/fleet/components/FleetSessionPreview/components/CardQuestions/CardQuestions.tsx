import type { FleetAsk } from "shared/types/fleet-said";

/** A Grill's or a Quick's questions by number, each with what the agent recommends. */
export function CardQuestions({ asks }: { asks: readonly FleetAsk[] }) {
	const inOrder = [...asks].sort((a, b) => a.n - b.n);
	return (
		<ol className="-mr-2 max-h-[min(55vh,480px)] space-y-2.5 overflow-y-auto pr-2">
			{inOrder.map(({ n, title, body, rec }) => (
				<li key={n} className="flex gap-2 text-[13px] leading-[17px]">
					{(asks.length > 1 || n > 1) && (
						<span className="min-w-3 shrink-0 text-right text-muted-foreground tabular-nums">
							{n}
						</span>
					)}
					<div className="min-w-0 flex-1 space-y-0.5 break-words">
						{title && <p className="font-semibold">{title}</p>}
						{body && (
							<p className="line-clamp-4 text-muted-foreground">{body}</p>
						)}
						{rec && (
							<p className="flex gap-1.5">
								<span className="shrink-0 text-muted-foreground">→</span>
								<span className="line-clamp-3 min-w-0">{rec}</span>
							</p>
						)}
					</div>
				</li>
			))}
		</ol>
	);
}
