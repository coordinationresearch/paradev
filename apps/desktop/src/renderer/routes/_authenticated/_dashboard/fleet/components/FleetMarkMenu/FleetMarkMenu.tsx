import { useLingui } from "@lingui/react/macro";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuShortcut,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { cn } from "@superset/ui/utils";
import { LuFlag, LuFlagOff } from "react-icons/lu";
import { useHotkeyDisplay } from "renderer/hotkeys";
import { useHostWorkspacesSelector } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { useFleetPriority } from "../../hooks/useFleetPriority";
import { type Priority, readName } from "../../utils/queue";
import { FLEET_GLASS_CLASSNAME } from "../FleetChatBox";
import { FleetMarkIcon } from "../FleetMarkIcon";

/**
 * The session's mark over its message box, the last circle of the row there as
 * on the iPhone, with the iPhone's menu. A flag stands
 * for no mark.
 */
export function FleetMarkMenu({
	workspaceId,
	onClosed,
}: {
	workspaceId: string;
	/** Takes the keyboard once the menu is gone. */
	onClosed?: () => void;
}) {
	const { t } = useLingui();
	const setPriority = useFleetPriority();
	const name = useHostWorkspacesSelector(
		({ findWorkspace }) => findWorkspace(workspaceId)?.name,
	);
	const shortcuts: Record<Priority, string> = {
		urgent: useHotkeyDisplay("FLEET_URGENT").text,
		high: useHotkeyDisplay("FLEET_HIGH").text,
	};
	if (name === undefined) return null;
	const mark = readName(name).priority;
	const label =
		mark === "urgent"
			? t({ message: "Marked urgent" })
			: mark === "high"
				? t({ message: "Marked important" })
				: t({ message: "Mark session" });
	const labels: Record<Priority, string> = {
		urgent: t({ message: "Mark urgent" }),
		high: t({ message: "Mark important" }),
	};
	const levels = (["urgent", "high"] as const).filter(
		(level) => level !== mark,
	);

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				aria-label={label}
				title={label}
				data-fleet-mark-menu={mark ?? "none"}
				className={cn(
					"pointer-events-auto ml-auto flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring data-[state=open]:text-foreground",
					FLEET_GLASS_CLASSNAME,
					// In a narrow chat the pills before it need the room more than a flag does. The sidebar's menu and the shortcuts still mark.
					!mark && "@max-[18rem]/pills:[:has(button)~&]:hidden",
				)}
			>
				{mark ? (
					<FleetMarkIcon priority={mark} className="size-4" />
				) : (
					<LuFlag className="size-3.5" />
				)}
			</DropdownMenuTrigger>
			<DropdownMenuContent
				side="top"
				align="end"
				sideOffset={8}
				onCloseAutoFocus={(event) => {
					if (!onClosed) return;
					event.preventDefault();
					onClosed();
				}}
			>
				{levels.map((level) => (
					<DropdownMenuItem
						key={level}
						onSelect={() => void setPriority(workspaceId, level)}
					>
						<FleetMarkIcon priority={level} className="size-3.5" />
						{labels[level]}
						{shortcuts[level] !== "Unassigned" && (
							<DropdownMenuShortcut>{shortcuts[level]}</DropdownMenuShortcut>
						)}
					</DropdownMenuItem>
				))}
				{mark && (
					<DropdownMenuItem
						onSelect={() => void setPriority(workspaceId, mark)}
					>
						<LuFlagOff className="size-3.5" />
						{t({ message: "Clear mark" })}
						{shortcuts[mark] !== "Unassigned" && (
							<DropdownMenuShortcut>{shortcuts[mark]}</DropdownMenuShortcut>
						)}
					</DropdownMenuItem>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
