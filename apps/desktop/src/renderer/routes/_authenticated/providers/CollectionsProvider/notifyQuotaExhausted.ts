import { toast } from "@superset/ui/sonner";

/**
 * What the user sees when localStorage is full and a write did not land.
 *
 * The write is dropped either way — there is genuinely no room, and dropping it
 * instead of throwing is what stops the freeze (see `withQuotaGuard`). This
 * only decides how loudly to say so, which is a product call rather than a
 * correctness one, so the modes are kept side by side and selected by
 * `QUOTA_NOTICE_MODE`:
 *
 * - `silent`: console only, matching how `terminal-runtime-registry` already
 *   handles the same error. Quietest, but the user later finds their layout
 *   reverted with no explanation.
 * - `notify`: also raises a toast. Explains the reverted layout, but offers
 *   nothing to act on.
 */
type QuotaNoticeMode = "silent" | "notify";

const QUOTA_NOTICE_MODE: QuotaNoticeMode = "notify";

const TOAST_ID = "localstorage-quota-exhausted";

const warnedStorageKeys = new Set<string>();

/**
 * Warns once per storage key. The loop this replaces fired ~40x a second, so an
 * un-deduped log would just relocate the problem; the toast dedupes separately
 * via a stable `id`, which lets a dismissed toast reappear on a later failure.
 */
function warnOnce(storageKey: string): void {
	if (warnedStorageKeys.has(storageKey)) return;
	warnedStorageKeys.add(storageKey);
	console.warn(
		`[collections] localStorage is full; "${storageKey}" will not persist. Changes stay in memory but revert on next launch.`,
	);
}

/**
 * `mode` defaults to the configured `QUOTA_NOTICE_MODE`; it is a parameter so
 * every branch stays reachable from tests regardless of which one ships.
 */
export function notifyQuotaExhausted(
	storageKey: string,
	mode: QuotaNoticeMode = QUOTA_NOTICE_MODE,
): void {
	warnOnce(storageKey);
	if (mode === "silent") return;

	toast.warning("Storage is full", {
		id: TOAST_ID,
		description:
			"Layout and sidebar changes are kept for this session but revert when Paradev restarts.",
	});
}
