import { LuCircleDashed } from "react-icons/lu";
import type { CleanStage } from "../../utils/cleanChoices";
import { STAGE_ICON } from "../../utils/queue";

/** What a heading of One list has where a section has its icon. */
export function FleetKindIcon({ kind }: { kind: CleanStage }) {
	return kind === "none" ? (
		<LuCircleDashed className="size-3" />
	) : (
		<span className="text-[11px] leading-none">{STAGE_ICON[kind]}</span>
	);
}
