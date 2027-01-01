import { HiOutlineComputerDesktop } from "react-icons/hi2";
import { LuBot } from "react-icons/lu";
import { FleetMacIcon } from "../FleetMacIcon";

/** Where a session can go: a Mac's own icon (null when it has none), or an agent. */
export function FleetMoveIcon({ image }: { image?: string | null }) {
	if (image) return <FleetMacIcon image={image} />;
	const Icon = image === null ? HiOutlineComputerDesktop : LuBot;
	return <Icon className="size-4" />;
}
