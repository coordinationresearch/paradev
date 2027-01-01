import { cn } from "@superset/ui/utils";
import { ITEM_MARK_CLASSNAME, itemKind } from "../../../../utils/itemKind";

/** What kind of item it is, as small as its name. */
export function ItemMark({ kind }: { kind: string | undefined }) {
	const { Icon, color } = itemKind(kind);
	return (
		<span
			aria-hidden
			className={cn(
				"flex size-[18px] shrink-0 items-center justify-center rounded-full",
				ITEM_MARK_CLASSNAME,
				color,
			)}
		>
			<Icon className="size-[11px]" />
		</span>
	);
}
