import { cn } from "@superset/ui/utils";
import type { FleetPagePicture } from "shared/types/fleet-pages";

/** A page's before and after side by side, or its one picture. */
export function FleetPagePictures({
	pictures,
}: {
	pictures: readonly FleetPagePicture[];
}) {
	if (pictures.length === 0) return null;
	return (
		<div
			className={cn("grid gap-1.5", pictures.length > 1 && "grid-cols-2")}
			data-fleet-pictures={pictures.length}
		>
			{pictures.map(({ src, label }) => (
				<figure key={label} className="min-w-0 space-y-1">
					<img
						src={src}
						alt={label || "From its page"}
						className="max-h-44 w-full rounded object-cover object-top"
					/>
					{label && (
						<figcaption className="text-[11px] text-muted-foreground">
							{label}
						</figcaption>
					)}
				</figure>
			))}
		</div>
	);
}
