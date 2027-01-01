import type { KindHeader } from "../../../../utils/kindHeaders";
import { useHeaderOpenMark } from "../../../../utils/openMark";
import { KIND_LABEL } from "../../../../utils/stageCounts";
import { FleetKindIcon } from "../../../FleetKindIcon";
import { FleetPinnedSection } from "../FleetPinnedSection";

/** A pinned copy of a heading of One list. */
export function FleetPinnedKind({
	kind,
	count,
	shown,
	isFolded,
	isFirstOpen,
	onJump,
}: KindHeader & { onJump: () => void }) {
	const openMark = useHeaderOpenMark(isFolded, shown, "queue");
	return (
		<FleetPinnedSection
			id={kind}
			section={isFirstOpen ? "queue" : undefined}
			icon={<FleetKindIcon kind={kind} />}
			label={KIND_LABEL[kind]}
			counts={count === null ? undefined : { stages: [], total: count }}
			openMark={isFolded ? openMark : undefined}
			onJump={onJump}
		/>
	);
}
