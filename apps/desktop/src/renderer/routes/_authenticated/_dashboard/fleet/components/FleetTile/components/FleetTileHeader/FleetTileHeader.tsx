import { type QueueItem, STAGE_ICON } from "../../../../utils/queue";
import { FleetNameWithProject } from "../../../FleetNameWithProject";
import { FleetTypeMark } from "../../../FleetTypeMark";

/** A tile's 28px header; a click opens its session. */
export function FleetTileHeader({
	slot,
	item,
	projectName,
	hostName,
	onOpen,
}: {
	slot: number;
	item: QueueItem;
	projectName: string | null;
	hostName: string;
	onOpen: (workspaceId: string) => void;
}) {
	const mark = item.priority === "urgent" ? "🚨" : item.priority ? "⭐" : null;
	return (
		<button
			type="button"
			onClick={() => onOpen(item.id)}
			className="flex h-7 shrink-0 items-center gap-2 border-border border-b px-2 text-left text-[13px] hover:bg-accent/50 group-focus-within:bg-accent"
		>
			<span className="tabular-nums">⌘{slot + 1}</span>
			<FleetTypeMark workspace={item} />
			<span>
				{mark}
				{STAGE_ICON[item.stage]}
			</span>
			<FleetNameWithProject projectName={projectName} className="flex-1">
				<span className="mr-1 truncate font-medium">{item.title}</span>
			</FleetNameWithProject>
			<span className="shrink-0 text-muted-foreground">{hostName}</span>
			<span className="shrink-0 tabular-nums">{item.tag}</span>
		</button>
	);
}
