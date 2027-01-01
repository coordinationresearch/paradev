import { expect, test } from "bun:test";
import type { FleetMiss } from "../../../../../../utils/fleetAsks";
import { unsentReason } from "./unsentReason";

const miss = (why: string | null, uncertain = false) =>
	({ why, uncertain }) as FleetMiss;

const SAYS = { movedOn: "It moved on.", look: "Look first." };

test.each([
	["The screen changed", false, SAYS.movedOn],
	["The question changed", false, SAYS.movedOn],
	["Your draft is in the box", false, "Your draft is in the box."],
	[
		"Something else is typing on that Mac. Press again",
		false,
		"Something else is typing on that Mac. Press again.",
	],
	[null, false, null],
	[null, true, SAYS.look],
	// It may be there, so nothing says that it came too late.
	["The screen changed", true, "The screen changed."],
])("%p (uncertain %p) reads %p", (why, uncertain, reason) => {
	expect(unsentReason(miss(why, uncertain), SAYS)).toBe(reason);
});
