import { app } from "electron";
import { env } from "main/env.main";
import { getWorkspaceName } from "shared/env.shared";
import { LEGACY_APP_NAME } from "./legacy-app-name";

const PRODUCT_NAMES = ["Paradev", LEGACY_APP_NAME];

/**
 * Swaps the product name for the display name and keeps any suffix ("Canary", a dev workspace).
 * Fleet: a packaged named install ("Paradev fleet") shows its display name alone, since that
 * name ("ParaFleet") already names the install.
 */
export function toAppDisplayName(
	appName: string,
	displayName: string,
	installName?: string,
): string {
	if (installName && appName.endsWith(` ${installName}`)) return displayName;
	const productName = PRODUCT_NAMES.find((name) => appName.startsWith(name));
	if (!productName) return appName;
	return displayName + appName.slice(productName.length);
}

export function getProductDisplayName(): string {
	return env.DESKTOP_DISPLAY_NAME;
}

export function getAppDisplayName(): string {
	return toAppDisplayName(
		app.name,
		env.DESKTOP_DISPLAY_NAME,
		app.isPackaged ? getWorkspaceName() : undefined,
	);
}
