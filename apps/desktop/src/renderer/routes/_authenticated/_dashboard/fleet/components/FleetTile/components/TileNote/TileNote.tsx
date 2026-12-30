import type { ReactNode } from "react";

export function TileNote({ children }: { children: ReactNode }) {
	return (
		<div className="flex h-full w-full items-center justify-center gap-2 text-muted-foreground text-sm">
			{children}
		</div>
	);
}
