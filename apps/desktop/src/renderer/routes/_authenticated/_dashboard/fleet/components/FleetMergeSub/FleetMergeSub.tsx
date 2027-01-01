import { cn } from "@superset/ui/utils";
import { LuMerge } from "react-icons/lu";
import type { MenuParts } from "renderer/lib/menuParts";
import { useMergeChoices } from "../../hooks/useMergeChoices";

interface FleetMergeSubProps {
	parts: MenuParts;
	workspaceId: string;
}

/**
 * Gives the session's work to another one of its project on its Mac, then
 * closes it. Fleet's move command does it, so /merge in the
 * chat and this menu refuse the same things.
 */
export function FleetMergeSub({ parts, workspaceId }: FleetMergeSubProps) {
	const { Item, Sub, SubTrigger, SubContent } = parts;
	const { sessions, mergeInto } = useMergeChoices(workspaceId);
	if (sessions.length === 0) return null;

	return (
		<Sub>
			<SubTrigger>
				<LuMerge className={cn("size-4", parts.iconClassName)} />
				Merge session into
			</SubTrigger>
			<SubContent className="max-h-80 min-w-40 max-w-72 overflow-y-auto">
				{sessions.map((session) => (
					<Item key={session.id} onSelect={() => mergeInto(session)}>
						<span className="truncate">{session.name}</span>
					</Item>
				))}
			</SubContent>
		</Sub>
	);
}
