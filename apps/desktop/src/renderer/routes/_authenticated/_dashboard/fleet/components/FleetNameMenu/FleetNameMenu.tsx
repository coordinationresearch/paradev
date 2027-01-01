import { MENU_ROW_CLASS } from "@superset/ui/lib/menu";
import { PopoverContent } from "@superset/ui/popover";
import { cn } from "@superset/ui/utils";
import { useEffect, useRef } from "react";
import type { FleetName, FleetNameGroup } from "../../utils/names";
import { FleetNameIcon } from "./components/FleetNameIcon";

// Rows and titles are 28px, so the list always ends partway through a row and shows there is more.
const LIST_HEIGHT = "max-h-[330px]";

/** The "@" menu of a session's message box. The keyboard stays in the box, which moves `selectedIndex`. */
export function FleetNameMenu({
	groups,
	selectedIndex,
	onSelect,
	onHover,
	onClose,
}: {
	groups: readonly FleetNameGroup[];
	selectedIndex: number;
	onSelect: (name: FleetName) => void;
	onHover: (index: number) => void;
	onClose: () => void;
}) {
	const listRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		listRef.current
			?.querySelector(`[data-index="${selectedIndex}"]`)
			?.scrollIntoView({ block: "nearest" });
	}, [selectedIndex]);

	let index = -1;
	return (
		<PopoverContent
			pointer={false}
			side="top"
			align="start"
			sideOffset={8}
			className="w-72 p-0 text-xs"
			onOpenAutoFocus={(event) => event.preventDefault()}
			onCloseAutoFocus={(event) => event.preventDefault()}
			// The popover hears Escape before the editor, which then ignores it.
			onEscapeKeyDown={(event) => {
				event.stopPropagation();
				onClose();
			}}
		>
			<div
				ref={listRef}
				role="listbox"
				aria-label="Names"
				className={cn("hide-scrollbar overflow-y-auto p-1", LIST_HEIGHT)}
			>
				{groups.map(({ kind, title, names }) => (
					// biome-ignore lint/a11y/useSemanticElements: options in a listbox group; a fieldset is for form controls
					<div key={kind} role="group" aria-label={title}>
						<p
							aria-hidden
							className="-top-1 sticky z-10 bg-popover px-2 pt-2 pb-1 font-medium text-muted-foreground"
						>
							{title}
						</p>
						{names.map((name) => {
							index += 1;
							const at = index;
							const isSelected = at === selectedIndex;
							return (
								<button
									key={name.id}
									type="button"
									role="option"
									tabIndex={-1}
									data-index={at}
									aria-selected={isSelected}
									className={cn(
										MENU_ROW_CLASS,
										"flex w-full scroll-mt-7 items-center text-left",
										isSelected && "bg-accent text-accent-foreground",
									)}
									onMouseMove={() => onHover(at)}
									onMouseDown={(event) => {
										event.preventDefault();
										onSelect(name);
									}}
								>
									<span className="flex size-4 shrink-0 items-center justify-center text-muted-foreground">
										<FleetNameIcon {...name} />
									</span>
									<span className="min-w-0 truncate font-medium">
										{name.name}
									</span>
									{name.hint && (
										<span className="max-w-[40%] shrink-0 truncate text-muted-foreground">
											{name.hint}
										</span>
									)}
								</button>
							);
						})}
					</div>
				))}
			</div>
		</PopoverContent>
	);
}
