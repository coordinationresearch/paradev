import { FleetSwapFooter } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetSwapFooter";
import { useGridSwapStore } from "renderer/routes/_authenticated/_dashboard/fleet/utils/gridSwap";
import { WorkspaceSwitcherFooter } from "./components/WorkspaceSwitcherFooter";
import {
	type SwitcherCycle,
	WorkspaceSwitcherList,
} from "./components/WorkspaceSwitcherList";

interface WorkspaceSwitcherViewProps {
	query: string;
	cycle: SwitcherCycle;
}

export function WorkspaceSwitcherView({
	query,
	cycle,
}: WorkspaceSwitcherViewProps) {
	const isSwapping = useGridSwapStore((state) => state.isOn);
	return (
		<>
			<WorkspaceSwitcherList query={query} cycle={cycle} />
			{!isSwapping ? <WorkspaceSwitcherFooter /> : <FleetSwapFooter />}
		</>
	);
}
