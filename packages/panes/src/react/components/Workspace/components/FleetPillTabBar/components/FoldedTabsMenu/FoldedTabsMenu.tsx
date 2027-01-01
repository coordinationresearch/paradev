import { Trans } from "@lingui/react/macro";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { headerPillItemClassName } from "@superset/ui/lib/header-pill";
import { cn } from "@superset/ui/utils";
import { ChevronDownIcon } from "lucide-react";
import type { ReactNode, Ref } from "react";
import type { Tab } from "../../../../../../../types";
import type { PaneRegistry } from "../../../../../../types";
import { FoldedTabItem } from "./components/FoldedTabItem";

interface FoldedTabsMenuProps<TData> {
	ref: Ref<HTMLButtonElement>;
	/** The ones with no room in the row, the newest first. The button only holds its width with none. */
	folded: Tab<TData>[];
	tabs: Tab<TData>[];
	registry: PaneRegistry<TData>;
	renderIcon?: (tab: Tab<TData>) => ReactNode;
	renderAccessory?: (tab: Tab<TData>) => ReactNode;
	renderDetail?: (tab: Tab<TData>, state: { isActive: boolean }) => ReactNode;
	onSelect: (tabId: string) => void;
}

export function FoldedTabsMenu<TData>({
	ref,
	folded,
	tabs,
	registry,
	renderIcon,
	renderAccessory,
	renderDetail,
	onSelect,
}: FoldedTabsMenuProps<TData>) {
	const count = folded.length;
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<button
					ref={ref}
					type="button"
					data-folded-tabs=""
					className={cn(
						headerPillItemClassName(false),
						"shrink-0 gap-0.5 whitespace-nowrap px-2 text-foreground tabular-nums outline-none focus-visible:bg-foreground/8 aria-expanded:bg-foreground/15",
						count === 0 && "invisible absolute",
					)}
				>
					<Trans>{count} earlier</Trans>
					<ChevronDownIcon className="size-3" />
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="start"
				sideOffset={8}
				className="ph-no-capture max-h-[min(28rem,var(--radix-dropdown-menu-content-available-height))] w-80 overflow-y-auto"
			>
				{folded.map((tab) => (
					<FoldedTabItem
						key={tab.id}
						tab={tab}
						tabs={tabs}
						registry={registry}
						icon={renderIcon?.(tab)}
						accessory={renderAccessory?.(tab)}
						detail={renderDetail?.(tab, { isActive: false })}
						onSelect={onSelect}
					/>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
