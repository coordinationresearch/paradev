import { HEADER_PILL_CLASS } from "@superset/ui/lib/header-pill";
import { cn } from "@superset/ui/utils";
import { useState } from "react";
import fleetMarkUrl from "renderer/assets/icons/fleet-mark.png";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { SidebarToggle } from "renderer/routes/_authenticated/_dashboard/components/SidebarToggle";
import { useHostWorkspacesSelector } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { FLEET_LIGHTS_WIDTH } from "shared/fleet-title-bar";
import { waitingCount } from "../../utils/queue";

// Each side waits for the other: macOS takes about 0.1 s to put its lights up or
// away, and the name showed through them.
const OUT_CLASS = "opacity-0 transition-opacity duration-75";
const PILL_INSET = 6;
const IN_CLASS = "transition-opacity duration-150";

/**
 * The window's top-left corner on the Mac: the app's icon, its name and how many
 * sessions wait on the user, which give
 * way to the stoplights and the sidebar button while the pointer is there, as
 * other Mac apps' do. Main reads the pointer (main/lib/fleet-lights).
 */
export function FleetBrand({ isPill = false }: { isPill?: boolean }) {
	const lightsWidth = FLEET_LIGHTS_WIDTH - (isPill ? PILL_INSET : 0);
	const [isLit, setIsLit] = useState(false);
	const waiting = useHostWorkspacesSelector(({ workspaces }) =>
		waitingCount(workspaces),
	);
	electronTrpc.window.onFleetLights.useSubscription(undefined, {
		onData: setIsLit,
	});
	return (
		<div
			className={cn(
				"relative flex h-7 items-center",
				isPill && [HEADER_PILL_CLASS, "pr-2.5 [-webkit-app-region:drag]!"],
			)}
			style={{
				minWidth: lightsWidth,
				marginLeft: isPill ? PILL_INSET : undefined,
			}}
			data-fleet-brand={isLit ? "lights" : "mark"}
		>
			<div
				className={cn(
					"flex items-center gap-1.5 font-semibold text-[13px]",
					isPill ? "pl-1" : "pl-3",
					"motion-reduce:transition-none",
					isLit ? OUT_CLASS : cn(IN_CLASS, "delay-150"),
				)}
			>
				{/* max-w-none: under Tailwind's max-width: 100% the row's min-content leaves the icon out and cuts its last button. */}
				<img src={fleetMarkUrl} alt="" className="size-[18px] max-w-none" />
				ParaFleet
				{waiting > 0 && (
					<span className="font-normal text-muted-foreground text-xs tabular-nums">
						{waiting}
					</span>
				)}
			</div>
			<div
				className={cn(
					"absolute left-0 flex justify-end focus-within:opacity-100",
					"motion-reduce:transition-none",
					isLit
						? cn(IN_CLASS, "delay-75")
						: cn(OUT_CLASS, "pointer-events-none"),
				)}
				style={{ width: lightsWidth }}
			>
				<SidebarToggle />
			</div>
		</div>
	);
}
