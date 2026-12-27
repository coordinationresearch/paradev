/**
 * Fleet: a named build run from a build folder is a test copy. It runs beside the installed one, so it takes
 * a home, profile and notifications port of its own, and leaves Fleet's request and answer files alone: with
 * the installed app's profile it would open that app's database and then exit on its single-instance lock.
 * Only the folders our own builds run from count, never just "outside Applications", so someone who opens a
 * downloaded copy from Downloads keeps their home when they move it. `--test-copy` marks one from anywhere else.
 */
const BUILD_FOLDERS = ["/release/mac-arm64/", "/paradev-fleet-look/"];
export const TEST_COPY_FLAG = "--test-copy";

export function isTestCopy({
	name,
	production,
	execPath,
	argv,
}: {
	name: string | undefined;
	production: boolean;
	execPath: string;
	argv: readonly string[];
}): boolean {
	if (!name || !production) return false;
	return (
		argv.includes(TEST_COPY_FLAG) ||
		BUILD_FOLDERS.some((folder) => execPath.includes(folder))
	);
}

/** The name a build's home and profile carry: "fleet", or "fleet-test" for a test copy. */
export function installName(
	name: string | undefined,
	testCopy: boolean,
): string | undefined {
	return name && testCopy ? `${name}-test` : name;
}
