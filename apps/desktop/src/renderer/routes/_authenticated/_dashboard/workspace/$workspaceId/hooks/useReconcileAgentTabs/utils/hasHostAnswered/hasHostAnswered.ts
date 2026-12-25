import { TRPCClientError } from "@trpc/client";
import { isHostServiceConnectionError } from "renderer/lib/utils/isHostServiceConnectionError";

/** An error the host itself sent counts: waiting longer would not change it. */
export function hasHostAnswered(
	listings: readonly PromiseSettledResult<unknown>[],
): boolean {
	return listings.every(
		(listing) =>
			listing.status === "fulfilled" ||
			!(
				isHostServiceConnectionError(listing.reason) ||
				isTimeout(listing.reason)
			),
	);
}

function isTimeout(error: unknown): boolean {
	return error instanceof TRPCClientError && error.data?.code === "TIMEOUT";
}
