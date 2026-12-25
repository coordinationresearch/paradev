/**
 * Fleet: a packaged named build always uses its own home. Every Paradev terminal exports the official
 * app's, and `open -a` hands it on, so a build opened from one would share that app's database and host.
 * Only the app process does: the host-service it starts must keep the home it is given, or its pty-daemon
 * socket and its terminals' home stop matching the host database's.
 */
export function takesNamedHome({
	name,
	production,
	appProcess,
	givenHome,
}: {
	name: string | undefined;
	production: boolean;
	appProcess: boolean;
	givenHome: string | undefined;
}): boolean {
	if (!name) return false;
	return (production && appProcess) || !givenHome?.trim();
}
