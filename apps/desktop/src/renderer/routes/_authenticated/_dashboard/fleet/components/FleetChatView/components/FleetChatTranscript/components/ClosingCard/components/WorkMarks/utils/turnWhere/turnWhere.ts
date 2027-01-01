interface Mark {
	state: "yes" | "no" | "unknown";
}

/** A key that isn't there doesn't apply. */
export interface TurnWhere {
	landed?: Mark;
	mac?: Mark;
	phone?: Mark;
}

/** Nothing about it can change by itself any more. */
export const isSettled = ({ landed, mac, phone }: TurnWhere) =>
	!landed ||
	[landed, mac, phone].every((mark) => !mark || mark.state === "yes");

/**
 * What was so once stays, whatever a later read couldn't tell. "iPhone: waiting"
 * doesn't, since the build can have installed since.
 */
export function keepKnown(
	before: TurnWhere | undefined,
	now: TurnWhere,
): TurnWhere {
	if (!before) return now;
	if (now.landed?.state === "unknown") {
		if (!before.landed) return now;
		return before.phone?.state === "no"
			? { ...before, phone: { state: "unknown" } }
			: before;
	}
	const kept = { ...now };
	if (now.mac?.state === "unknown" && before.mac) kept.mac = before.mac;
	if (now.phone?.state === "unknown" && before.phone?.state === "yes")
		kept.phone = before.phone;
	return kept;
}
