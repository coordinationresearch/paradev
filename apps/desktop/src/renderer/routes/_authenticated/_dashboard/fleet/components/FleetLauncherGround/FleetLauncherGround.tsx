import { DialogPortal } from "@superset/ui/dialog";

/** Dims the app behind ⌘K, and takes the click that closes it, so it doesn't also land in a terminal. */
export function FleetLauncherGround({ isOpen }: { isOpen: boolean }) {
	return (
		<DialogPortal>
			<div
				data-fleet-launcher-ground
				data-state={isOpen ? "open" : "closed"}
				className="data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 fixed inset-0 z-50 bg-black/30 duration-200 data-[state=closed]:animate-out data-[state=open]:animate-in"
			/>
		</DialogPortal>
	);
}
