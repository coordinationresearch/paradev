const ADDRESS =
	/http:\/\/127\.0\.0\.1:\d+\/(?:versions|publishes|latest)\/[^\s"'\\]*/g;

let isExpected = false;

/** Called before the first private page opens; until then events pass unread. */
export function expectPrivateAddresses(): void {
	isExpected = true;
}

function scrub(value: unknown): unknown {
	if (typeof value === "string") {
		return value.includes("127.0.0.1")
			? value.replace(ADDRESS, "private-page:")
			: value;
	}
	if (Array.isArray(value)) {
		for (const [i, item] of value.entries()) value[i] = scrub(item);
	} else if (value && Object.getPrototypeOf(value) === Object.prototype) {
		const fields = value as Record<string, unknown>;
		for (const key of Object.keys(fields)) fields[key] = scrub(fields[key]);
	}
	return value;
}

/**
 * Fleet: a private page's address is a credential, and the browser lists each
 * frame it loads in the timings that analytics and recordings read.
 */
export function dropPrivateAddresses<
	T extends { properties: Record<string, unknown> } | null,
>(capture: T): T {
	if (isExpected && capture) scrub(capture.properties);
	return capture;
}
