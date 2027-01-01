import { FleetKeys } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetKeys";

interface KeyCapsProps {
	keys: string[];
	className?: string;
}

/** Fleet: the same caps as the rows' own ⌘ numbers. */
export function KeyCaps({ keys, className }: KeyCapsProps) {
	return <FleetKeys keys={keys.join("")} className={className} />;
}
