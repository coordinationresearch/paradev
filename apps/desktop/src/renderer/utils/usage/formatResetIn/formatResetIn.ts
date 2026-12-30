import { msg } from "@lingui/core/macro";
import { i18n } from "@superset/i18n";
import { formatDate, formatHours } from "@superset/i18n/format";

/** Formats the time until a quota window resets, e.g. "2d 4h", "3.2h", "14m". */
export function formatResetIn(resetsAt: Date, now: Date = new Date()): string {
	const diffMs = resetsAt.getTime() - now.getTime();
	if (diffMs <= 0) {
		return i18n._(msg({ message: "now" }));
	}

	const minutes = Math.ceil(diffMs / 60_000);
	const days = Math.floor(minutes / (60 * 24));
	const hours = Math.floor((minutes % (60 * 24)) / 60);

	if (days > 0) {
		return hours > 0
			? i18n._(
					msg({
						message: `${days}d ${hours}h`,
					}),
				)
			: i18n._(msg({ message: `${days}d` }));
	}
	if (hours > 0) return formatHours(minutes, "up");
	return i18n._(msg({ message: `${minutes}m` }));
}

/**
 * Full reset caption: countdown plus the absolute time — clock time when the
 * reset lands within 24h, date otherwise. e.g. "Resets in 2.2h · 3:22 PM",
 * "Resets in 5d 13h · Aug 21".
 */
export function formatResetLabel(
	resetsAt: Date,
	now: Date = new Date(),
): string {
	const diffMs = resetsAt.getTime() - now.getTime();
	if (diffMs <= 0) {
		return i18n._(msg({ message: "Resets now" }));
	}

	const within24h = diffMs < 24 * 60 * 60 * 1000;
	const absolute = within24h
		? formatDate(resetsAt, {
				hour: "numeric",
				minute: "2-digit",
			})
		: formatDate(resetsAt, {
				month: "short",
				day: "numeric",
			});
	const countdown = formatResetIn(resetsAt, now);
	return i18n._(
		msg({
			message: `Resets in ${countdown} · ${absolute}`,
		}),
	);
}
