import { formatHours } from "@superset/i18n/format";

/**
 * The stage hook writes a tag at the end of a workspace's name ("⏳ 3h",
 * "🟢 40m · done ~7:00"). The grid and the sidebar both read it through
 * `splitTag`, so the two cannot disagree on where the name ends.
 */
const SPAN = String.raw`(?:\d+(?:\.\d)?[mhd](?:\d+m)?(?: late)?|due now)`;
const CLOCK = String.raw`(?:2[0-3]|[01]?\d):[0-5]\d`;
const TAG = new RegExp(
	String.raw`\s+((?:🟢|🟠|🔴)\s+${SPAN}(?:\s+·\s+done\s+~${CLOCK})?|⏳\s+${SPAN}|⚠️ limit|${CLOCK})$`,
	"u",
);
const FINISH = " · done ~";

/** The name before the hook's tag, and the tag ("" when there is none). */
export function splitTag(name: string): { label: string; tag: string } {
	const match = TAG.exec(name);
	if (!match?.[1]) return { label: name, tag: "" };
	return { label: name.slice(0, match.index), tag: match[1] };
}

/** Time left, its last 5 minutes (or a usage limit), past due, or a wait on the user. */
export type TagTone = "onTime" | "soon" | "late" | "waited";

const TONES: readonly [icon: string, tone: TagTone][] = [
	["🟢", "onTime"],
	["🟠", "soon"],
	["🔴", "late"],
	["⏳", "waited"],
	["⚠️", "soon"],
];

/** A Mac whose hook is older writes "1h15m", which no row shows. */
function oneNumber(span: string, tone: TagTone): string {
	return span.replace(/^(\d+)h(\d+)m/u, (_, hours, minutes) =>
		formatHours(
			Number(hours) * 60 + Number(minutes),
			tone === "onTime" || tone === "soon" ? "up" : "down",
		),
	);
}

/**
 * "🟢 40m · done ~7:00" as a row draws it: its part that is never cut, without
 * the emoji, whose meaning the tone carries, and its finish time.
 */
export function shortTag(tag: string): {
	head: string;
	finish: string;
	tone: TagTone;
} {
	const at = tag.indexOf(FINISH);
	const whole = at < 0 ? tag : tag.slice(0, at);
	const finish = at < 0 ? "" : tag.slice(at + 3);
	for (const [icon, tone] of TONES)
		if (whole.startsWith(`${icon} `))
			return {
				head: oneNumber(whole.slice(icon.length + 1), tone),
				finish,
				tone,
			};
	return { head: whole, finish, tone: "waited" };
}
