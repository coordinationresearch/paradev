import type { FleetSaid } from "shared/types/fleet-said";
import type { Stage } from "../queue";
import { plain } from "../saidLine";
import { sessionCard } from "../sessionCard";
import { sessionRecap } from "../sessionRecap";

/**
 * A Detailed row's second line: what the session last asked or reported, as on
 * its hover card. "" when nothing was read from its Mac.
 */
export function rowSaid({
	name,
	stage,
	said,
	isChoosing = false,
}: {
	name: string;
	stage: Stage;
	said: FleetSaid | null;
	isChoosing?: boolean;
}): string {
	if (!said) return "";
	const { text, asks } = sessionCard({
		name,
		rowStage: stage,
		said,
		isChoosing,
	});
	const [first] = asks;
	if (first && asks.length === 1) return plain(first.body || first.title);
	if (first)
		return `${asks.length} questions: ${asks.map(({ title }) => plain(title)).join(", ")}`;
	return text || sessionRecap(said).result;
}
