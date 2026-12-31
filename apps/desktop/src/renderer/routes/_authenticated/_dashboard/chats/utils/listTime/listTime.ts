import { formatRelativeOrDate } from "@superset/i18n/format";

const DAY_MS = 24 * 60 * 60 * 1000;

const startOfDay = (date: Date) =>
	new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** Whole calendar days from `at` to `now`: 0 today, 1 yesterday. */
export const daysAgo = (at: Date, now: Date) =>
	Math.round((startOfDay(now) - startOfDay(at)) / DAY_MS);

/** When a chat last moved, as a list row says it: "5m ago", or a date past a week. */
export const listTime = (at: Date, now: Date) => formatRelativeOrDate(at, now);
