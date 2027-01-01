import { cn } from "@superset/ui/utils";
import { useEffect, useRef } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";
import type { Stage } from "../../utils/queue";
import { rowSaid } from "../../utils/rowSaid";

/**
 * A Detailed row's second line, as dim beside the name as the row's time is.
 * `FleetSaidReader` reads the words it shows.
 */
export function FleetRowSaid({
	workspace: { id, hostId, name },
	stage,
	isChoosing,
	isNameBright = false,
}: {
	workspace: { id: string; hostId: string; name: string };
	stage: Stage;
	isChoosing: boolean;
	/** The name is at full opacity, as on the open row, and not at its usual 80%. */
	isNameBright?: boolean;
}) {
	const { data: said = null } = electronTrpc.window.getFleetSaid.useQuery(
		{ hostId },
		{
			enabled: false,
			gcTime: Number.POSITIVE_INFINITY,
			select: (all) => all?.[id] ?? null,
		},
	);
	const utils = electronTrpc.useUtils();
	const readAt = useRef(stage);
	useEffect(() => {
		if (readAt.current === stage) return;
		readAt.current = stage;
		void utils.window.getFleetSaid.invalidate({ hostId });
	}, [stage, hostId, utils]);
	const line = rowSaid({ name, stage, said, isChoosing });
	if (!line) return null;
	return (
		<span
			data-fleet-said=""
			className={cn(
				"col-span-2 row-start-2 truncate text-foreground text-xs leading-4",
				isNameBright ? "opacity-70" : "opacity-56",
			)}
		>
			{line}
		</span>
	);
}
