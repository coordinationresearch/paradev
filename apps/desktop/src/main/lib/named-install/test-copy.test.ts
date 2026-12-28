import { describe, expect, test } from "bun:test";
import { resolveNamedInstall } from "./named-install";
import { ignoresWindowUse, installName, isTestCopy } from "./test-copy";

const APP = "Paradev Fleet.app/Contents/MacOS/Paradev Fleet";
const installed = {
	name: "fleet",
	production: true,
	execPath: `/Applications/${APP}`,
	argv: [`/Applications/${APP}`],
};

describe("isTestCopy", () => {
	test("the installed app isn't one", () => {
		expect(isTestCopy(installed)).toBe(false);
	});

	test.each([
		`/Users/me/Desktop/Repos/Paradev/apps/desktop/release/mac-arm64/${APP}`,
		`/Users/me/Library/Caches/paradev-fleet-build/abc/apps/desktop/release/mac-arm64/${APP}`,
		`/Users/me/Library/Caches/paradev-fleet-look/abc/${APP}`,
	])("a build folder's copy is one: %s", (execPath) => {
		expect(isTestCopy({ ...installed, execPath })).toBe(true);
	});

	test("a downloaded copy opened from Downloads keeps the installed home", () => {
		const execPath = `/Users/me/Downloads/${APP}`;
		expect(isTestCopy({ ...installed, execPath })).toBe(false);
	});

	test("the flag marks a copy from anywhere", () => {
		const argv = [...installed.argv, "--test-copy"];
		expect(isTestCopy({ ...installed, argv })).toBe(true);
	});

	test("the official app and a dev build are never one", () => {
		const execPath = `/x/release/mac-arm64/${APP}`;
		expect(isTestCopy({ ...installed, execPath, name: undefined })).toBe(false);
		expect(isTestCopy({ ...installed, execPath, production: false })).toBe(
			false,
		);
	});
});

test("only a test copy's use is ignored, unless it tests sizes", () => {
	expect(ignoresWindowUse(false, installed.argv)).toBe(false);
	expect(ignoresWindowUse(true, installed.argv)).toBe(true);
	expect(ignoresWindowUse(true, [...installed.argv, "--size-terminals"])).toBe(
		false,
	);
});

test("a test copy's home and profile differ from the installed app's", () => {
	const at = (testCopy: boolean) =>
		resolveNamedInstall({
			name: installName("fleet", testCopy),
			userHomeDir: "/Users/me",
			machineId: () => "machine",
		});
	expect(at(false)?.env.SUPERSET_HOME_DIR).toBe("/Users/me/.paradev-fleet");
	expect(at(true)?.env.SUPERSET_HOME_DIR).toBe("/Users/me/.paradev-fleet-test");
	expect(at(true)?.appName).toBe("Paradev fleet-test");
	// Both serve this Mac's one host.
	expect(at(true)?.env.HOST_CLIENT_ID).toBe(at(false)?.env.HOST_CLIENT_ID);
	expect(installName(undefined, true)).toBeUndefined();
});
