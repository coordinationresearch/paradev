import type { FleetRelaunch } from "main/lib/fleet-relaunch";
import { useState } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { RelaunchButton } from "./components/RelaunchButton";

/** How many changes wait in a new build, first in the header; Fleet installs it by itself once the user steps away. */
export function FleetRelaunchButton() {
	const [relaunch, setRelaunch] = useState<FleetRelaunch | null>(null);
	electronTrpc.window.onFleetRelaunch.useSubscription(undefined, {
		onData: setRelaunch,
	});
	const ask = electronTrpc.window.askFleetRelaunch.useMutation();

	if (!relaunch) return null;
	return <RelaunchButton relaunch={relaunch} onRelaunch={() => ask.mutate()} />;
}
