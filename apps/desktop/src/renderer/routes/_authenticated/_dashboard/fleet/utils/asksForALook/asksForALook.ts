import type { Stage } from "../queue";

const ASKS: ReadonlySet<Stage> = new Set([
	"grill",
	"quick",
	"review",
	"peek",
	"done",
]);

/** Whether a reply in this stage is for the user: a Running session's check-ins never count as unread. */
export const asksForALook = (stage: Stage | null): boolean =>
	stage !== null && ASKS.has(stage);
