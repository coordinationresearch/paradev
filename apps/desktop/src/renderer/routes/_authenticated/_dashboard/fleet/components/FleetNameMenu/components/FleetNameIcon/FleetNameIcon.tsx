import { getInitials } from "@superset/shared/names";
import { Avatar, AvatarFallback } from "@superset/ui/avatar";
import { LuMonitor } from "react-icons/lu";
import {
	getPresetIcon,
	useIsDarkTheme,
} from "renderer/assets/app-icons/preset-icons";
import { ProjectThumbnail } from "renderer/routes/_authenticated/components/ProjectThumbnail";
import type { FleetName } from "../../../../utils/names";
import { FleetMacIcon } from "../../../FleetMacIcon";

export function FleetNameIcon({ kind, name, hint, image, color }: FleetName) {
	const isDark = useIsDarkTheme();
	if (kind === "project" || kind === "session") {
		return (
			<ProjectThumbnail
				projectName={kind === "session" ? (hint ?? name) : name}
				iconUrl={image}
				color={color}
				className="size-4 text-[9px]"
			/>
		);
	}
	if (kind === "mac") {
		return image ? (
			<FleetMacIcon image={image} />
		) : (
			<LuMonitor className="size-4" />
		);
	}
	if (kind === "person") {
		return (
			<Avatar aria-hidden className="size-4">
				<AvatarFallback className="bg-foreground/15 font-medium text-[7px] text-foreground/80">
					{getInitials(name)}
				</AvatarFallback>
			</Avatar>
		);
	}
	const maker = getPresetIcon(image ?? "", isDark);
	return maker ? (
		<img alt="" className="size-4 object-contain" src={maker} />
	) : null;
}
