import { cn } from "@superset/ui/utils";
import { useState } from "react";
import fleetMarkUrl from "renderer/assets/icons/fleet-mark.png";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { SidebarToggle } from "renderer/routes/_authenticated/_dashboard/components/SidebarToggle";
import { FLEET_LIGHTS_WIDTH } from "shared/fleet-title-bar";

// Each side waits for the other: macOS takes about 0.1 s to put its lights up or
// away, and the name showed through them.
const OUT_CLASS = "opacity-0 transition-opacity duration-75";
const IN_CLASS = "transition-opacity duration-150";

/**
 * The window's top-left corner on the Mac: the app's icon and name, which give
 * way to the stoplights and the sidebar button while the pointer is there, as
 * other Mac apps' do. Main reads the pointer (main/lib/fleet-lights).
 */
export function FleetBrand() {
	const [isLit, setIsLit] = useState(false);
	electronTrpc.window.onFleetLights.useSubscription(undefined, {
		onData: setIsLit,
	});
	return (
		<div
			className="relative flex h-7 items-center"
			style={{ width: FLEET_LIGHTS_WIDTH }}
			data-fleet-brand={isLit ? "lights" : "mark"}
		>
			<div
				className={cn(
					"flex items-center gap-1.5 pl-3 font-semibold text-[13px]",
					"motion-reduce:transition-none",
					isLit ? OUT_CLASS : cn(IN_CLASS, "delay-150"),
				)}
			>
				<img src={fleetMarkUrl} alt="" className="size-[18px]" />
				ParaFleet
			</div>
			<div
				className={cn(
					"absolute right-0 focus-within:opacity-100",
					"motion-reduce:transition-none",
					isLit
						? cn(IN_CLASS, "delay-75")
						: cn(OUT_CLASS, "pointer-events-none"),
				)}
			>
				<SidebarToggle />
			</div>
		</div>
	);
}
