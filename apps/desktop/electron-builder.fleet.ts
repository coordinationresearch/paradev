/**
 * Paradev Fleet, a named build installed beside the official app. Build it with
 * SUPERSET_WORKSPACE_NAME=fleet, which gives it a separate profile, data folder,
 * host id and sign-in link (src/main/lib/named-install).
 */
import {
	ACCEPTED_PROTOCOL_SCHEMES,
	PROTOCOL_SCHEMES,
} from "@superset/shared/constants";
import type { Configuration } from "electron-builder";
import baseConfig from "./electron-builder";
import { localizeMacDisplayName } from "./scripts/localize-display-name";

// Fleet: the bundle keeps its file name, so installs and upkeep find it; Finder, the Dock and the menu show ParaFleet.
const productName = "Paradev Fleet";
const displayName = "ParaFleet";

const config: Configuration = {
	...baseConfig,
	appId: process.env.FLEET_APP_ID ?? "com.example.paradev-fleet",
	productName,
	afterPack: localizeMacDisplayName(displayName, productName),
	publish: null,
	// It takes the official app's links too (TAKES_OFFICIAL_LINKS in src/shared/constants.ts).
	protocols: {
		name: productName,
		schemes: [`${PROTOCOL_SCHEMES.PROD}-fleet`, ...ACCEPTED_PROTOCOL_SCHEMES],
	},
	mac: {
		...baseConfig.mac,
		target: "dir",
		// Paradev's pixel braces in see-through glass, orange and white on black, so the two apps differ in the Dock.
		icon: "src/resources/build/icons/icon-fleet.icns",
		identity: "-",
		hardenedRuntime: false,
		notarize: false,
		extendInfo: {
			...(baseConfig.mac?.extendInfo as Record<string, unknown>),
			CFBundleName: productName,
			CFBundleExecutable: productName,
			CFBundleDisplayName: productName,
		},
	},
};

export default config;
