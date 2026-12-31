import { formatDateTime, formatHours } from "@superset/i18n/format";

const MINUTE_MS = 60_000;
const HALF_DAY_MIN = 12 * 60;
const CLOCK = String.raw`~?(\d{1,2}):([0-5]\d)(?:\s*([ap])\.?m\.?)?`;
const SAID = new RegExp(
	String.raw`^until\s+${CLOCK}(?:,?\s+done\s+(?:by\s+|at\s+|around\s+)?${CLOCK})?$`,
	"i",
);
/** The hook's own steps, so a card and its sidebar row show one number. */
const LATE_STEPS = [45, 30, 20, 15, 10, 5, 4, 3, 2, 1];

/** Each step on the wall clock, so a daylight saving change doesn't move it. */
function addMinutes(from: number, minutes: number): number {
	const time = new Date(from);
	time.setMinutes(time.getMinutes() + minutes, 0, 0);
	return time.getTime();
}

/**
 * The next time a clock shows `hour:minute` from `from` on, which may be this
 * minute, or the one just past when the next is more than `maxAhead` minutes
 * ahead, by default half its cycle.
 */
function clockAt(
	[hour, minute, half]: (string | undefined)[],
	from: number,
	maxAhead?: number,
): number | null {
	const hours = Number(hour);
	if (hours > 23) return null;
	const isWholeDay = !!half || hours > 12 || hours === 0;
	const start = new Date(from);
	const said =
		(half ? (hours % 12) + (half.toLowerCase() === "p" ? 12 : 0) : hours) * 60 +
		Number(minute);
	const cycle = isWholeDay ? 2 * HALF_DAY_MIN : HALF_DAY_MIN;
	const ahead =
		(said - start.getHours() * 60 - start.getMinutes() + 4 * HALF_DAY_MIN) %
		cycle;
	return addMinutes(
		from,
		ahead > (maxAhead ?? cycle / 2) ? ahead - cycle : ahead,
	);
}

function left(ms: number): string {
	const exact = Math.ceil(ms / MINUTE_MS);
	const minutes = exact > 10 && exact < 60 ? Math.ceil(exact / 5) * 5 : exact;
	return minutes < 60 ? `${minutes}m` : formatHours(minutes, "up");
}

function late(ms: number): string {
	const minutes = Math.floor(ms / MINUTE_MS);
	return minutes < 60
		? `${LATE_STEPS.find((step) => step <= minutes) ?? 0}m`
		: formatHours(minutes);
}

/** "done in ~50m", or "" once `minutes` has run out. */
export function finishIn(minutes: number | null): string {
	return minutes !== null && minutes > 0
		? `done in ~${left(minutes * MINUTE_MS)}`
		: "";
}

/**
 * "until 1:02, done ~1:40" of a reply written at `at`, as time from now: "15m
 * left, done in ~50m", then "10m late". Null for words that aren't such times,
 * as "until tomorrow 9:00".
 */
export function stageTime(
	until: string,
	at: number,
	now: number,
): { text: string; exact: string } | null {
	const said = SAID.exec(until.trim());
	if (!said) return null;
	const due = clockAt(said.slice(1, 4), at);
	if (due === null) return null;
	const finish = said[4] ? clockAt(said.slice(4, 7), due, HALF_DAY_MIN) : null;
	const gap = due - now;
	const report =
		gap > 0
			? `${left(gap)} left`
			: gap > -MINUTE_MS
				? "due now"
				: `${late(-gap)} late`;
	return {
		text: [report, finish && finishIn((finish - now) / MINUTE_MS)]
			.filter(Boolean)
			.join(", "),
		exact: [
			`Until ${formatDateTime(due)}`,
			finish &&
				`done ~${formatDateTime(finish, {
					timeStyle: "short",
					...(new Date(finish).getDate() !== new Date(due).getDate() && {
						dateStyle: "medium",
					}),
				})}`,
		]
			.filter(Boolean)
			.join(", "),
	};
}
