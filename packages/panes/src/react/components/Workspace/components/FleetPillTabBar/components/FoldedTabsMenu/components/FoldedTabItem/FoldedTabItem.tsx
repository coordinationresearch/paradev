import { DropdownMenuItem } from "@superset/ui/dropdown-menu";
import type { ReactNode } from "react";
import type { Tab } from "../../../../../../../../../types";
import type { PaneRegistry } from "../../../../../../../../types";
import { useTabTitle } from "../../../../../../utils/useTabTitle";

interface FoldedTabItemProps<TData> {
	tab: Tab<TData>;
	tabs: Tab<TData>[];
	registry: PaneRegistry<TData>;
	icon: ReactNode;
	accessory: ReactNode;
	detail: ReactNode;
	onSelect: (tabId: string) => void;
}

export function FoldedTabItem<TData>({
	tab,
	tabs,
	registry,
	icon,
	accessory,
	detail,
	onSelect,
}: FoldedTabItemProps<TData>) {
	const title = useTabTitle(tab, tabs, registry);
	return (
		<DropdownMenuItem onSelect={() => onSelect(tab.id)}>
			<span className="flex size-4 shrink-0 items-center justify-center leading-none">
				{icon}
			</span>
			<span className="min-w-0 flex-1 truncate">{title}</span>
			<span className="flex shrink-0 items-center empty:hidden">
				{accessory}
			</span>
			{detail}
		</DropdownMenuItem>
	);
}
