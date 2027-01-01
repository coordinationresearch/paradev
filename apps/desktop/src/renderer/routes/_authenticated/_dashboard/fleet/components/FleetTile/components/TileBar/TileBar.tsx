import type { ReactNode } from "react";
import type { QueueItem } from "../../../../utils/queue";
import { FleetGridMark } from "../../../FleetGridMark";
import { FleetNameWithProject } from "../../../FleetNameWithProject";
import { FleetRowName } from "../../../FleetRowName";

/** The big session's name in the window's top row, as its own page has it. A click opens that page. */
export function TileBar({
	item,
	name,
	projectName,
	onOpen,
	children,
}: {
	item: QueueItem;
	/** With the stage hook's icons and time. */
	name: string;
	projectName: string | null;
	onOpen: () => void;
	/** The view switch and the pin. */
	children?: ReactNode;
}) {
	return (
		<div className="drag flex h-full min-w-0 flex-1 items-center gap-1 pr-1.5 pl-1.5 text-[13px]">
			<FleetGridMark slot={0} item={item} />
			<FleetNameWithProject projectName={projectName} className="flex-1">
				<button
					type="button"
					data-fleet-open=""
					onClick={onOpen}
					className="no-drag flex h-6 min-w-0 max-w-full items-center rounded-md px-1.5 font-medium hover:bg-accent/50"
				>
					<FleetRowName
						name={name}
						className="ml-0"
						tooltip
						withTime
						withStage
					/>
				</button>
			</FleetNameWithProject>
			{children}
		</div>
	);
}
