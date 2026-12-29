import { describe, expect, test } from "bun:test";
import { hostIdFromMachineId } from "@superset/shared/host-info";
import { resolveNamedInstall } from "./named-install";

const base = { userHomeDir: "/Users/me", machineId: () => "machine" };

describe("resolveNamedInstall", () => {
	test("leaves the official app alone", () => {
		expect(resolveNamedInstall({ ...base, name: undefined })).toBeNull();
	});

	test("gives a named build its own folder and this Mac's own host id", () => {
		const install = resolveNamedInstall({ ...base, name: "fleet" });
		expect(install?.appName).toBe("Paradev fleet");
		expect(install?.env.SUPERSET_HOME_DIR).toBe("/Users/me/.paradev-fleet");
		expect(install?.env.HOST_CLIENT_ID).toBe(hostIdFromMachineId("machine"));
	});
});
