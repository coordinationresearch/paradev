import { Kbd } from "@superset/ui/kbd";
import type { ReactNode } from "react";
import { type QueueItem, STAGE_ICON } from "../../../../utils/queue";
import { shortTag } from "../../../../utils/rowName";
import { FleetNameWithProject } from "../../../FleetNameWithProject";
import { FleetRowTime } from "../../../FleetRowTime";
import { FleetTypeMark } from "../../../FleetTypeMark";

/** A tile's 28px header; a click on the name opens its session. */
export function FleetTileHeader({
	slot,
	item,
	projectName,
	hostName,
	onOpen,
	children,
}: {
	slot: number;
	item: QueueItem;
	projectName: string | null;
	hostName: string;
	onOpen: () => void;
	/** The view switch and the pin. */
	children?: ReactNode;
}) {
	const mark = item.priority === "urgent" ? "🚨" : item.priority ? "⭐" : null;
	const { head, finish, tone } = shortTag(item.tag);
	return (
		<div className="flex h-7 shrink-0 items-center gap-1.5 border-border border-b pr-1.5 text-[13px] group-focus-within:bg-accent">
			<button
				type="button"
				onClick={onOpen}
				className="flex h-full min-w-0 flex-1 items-center gap-2 pl-2 text-left outline-none hover:bg-accent/50 focus-visible:underline"
			>
				<Kbd className="h-4 shrink-0 gap-0 tabular-nums">⌘{slot + 1}</Kbd>
				<FleetTypeMark workspace={item} />
				<span className="shrink-0">
					{mark}
					{STAGE_ICON[item.stage]}
				</span>
				<FleetNameWithProject projectName={projectName} className="flex-1">
					<span className="mr-1 truncate font-medium">{item.title}</span>
				</FleetNameWithProject>
				<span className="shrink-0 text-muted-foreground">{hostName}</span>
				<FleetRowTime head={head} tone={tone} />
				{finish && (
					<span className="shrink-0 text-muted-foreground tabular-nums">
						{`· ${finish}`}
					</span>
				)}
			</button>
			{children}
		</div>
	);
}
