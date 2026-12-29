import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import {
	HEADER_ICON_BUTTON_CLASS,
	HEADER_ICON_STROKE_WIDTH,
} from "@superset/ui/lib/header-controls";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import { BrushCleaning } from "lucide-react";
import { useRef } from "react";
import { LuChevronDown } from "react-icons/lu";
import { HotkeyLabel, useHotkey } from "renderer/hotkeys";
import { type CleanLayout, useFleetSettings } from "../../utils/fleetSettings";

const LAYOUTS: readonly [CleanLayout, string][] = [
	["one", "One project"],
	["projects", "Every project"],
	["list", "One list"],
];

/** Turns clean mode on and off, as ⌘⇧E does while the sidebar shows. While it's on, the arrow beside it picks what it lists. */
export function FleetCleanButton() {
	const isClean = useFleetSettings((state) => state.isClean);
	const toggle = useFleetSettings((state) => state.toggleClean);
	const layout = useFleetSettings((state) => state.cleanLayout);
	const setLayout = useFleetSettings((state) => state.setCleanLayout);
	const pickedByPointer = useRef(false);
	const label = isClean ? "Show everything" : "Only what waits on you";
	useHotkey("FLEET_CLEAN", (event) => {
		if (!event.repeat) toggle();
	});

	return (
		<div
			className={cn(
				"no-drag flex shrink-0 items-center rounded-md",
				isClean && "bg-fill-selected",
			)}
		>
			<Tooltip delayDuration={1000}>
				<TooltipTrigger asChild>
					<button
						type="button"
						onClick={toggle}
						aria-label="Clean mode"
						aria-pressed={isClean}
						className={cn(
							HEADER_ICON_BUTTON_CLASS,
							isClean && "w-6 text-foreground",
						)}
					>
						<BrushCleaning
							className="size-4"
							strokeWidth={HEADER_ICON_STROKE_WIDTH}
						/>
					</button>
				</TooltipTrigger>
				<TooltipContent side="bottom">
					<HotkeyLabel label={label} id="FLEET_CLEAN" />
				</TooltipContent>
			</Tooltip>
			{isClean && (
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<button
							type="button"
							aria-label="Clean mode layout"
							className={cn(
								HEADER_ICON_BUTTON_CLASS,
								"w-4 data-[state=open]:text-foreground",
							)}
						>
							<LuChevronDown className="size-3" />
						</button>
					</DropdownMenuTrigger>
					<DropdownMenuContent
						align="start"
						onPointerUp={() => {
							pickedByPointer.current = true;
						}}
						onKeyDown={() => {
							pickedByPointer.current = false;
						}}
						onCloseAutoFocus={(event) => {
							// Focus put back by code draws a ring, even after a mouse press.
							if (pickedByPointer.current) event.preventDefault();
							pickedByPointer.current = false;
						}}
					>
						<DropdownMenuRadioGroup
							value={layout}
							onValueChange={(value) => setLayout(value as CleanLayout)}
						>
							{LAYOUTS.map(([value, name]) => (
								<DropdownMenuRadioItem key={value} value={value}>
									{name}
								</DropdownMenuRadioItem>
							))}
						</DropdownMenuRadioGroup>
					</DropdownMenuContent>
				</DropdownMenu>
			)}
		</div>
	);
}
