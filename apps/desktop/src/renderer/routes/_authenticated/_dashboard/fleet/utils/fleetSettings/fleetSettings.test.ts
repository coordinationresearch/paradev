import { expect, test } from "bun:test";
import { DEFAULT_FLEET_SETTINGS, migrateFleetSettings } from "./fleetSettings";

test("what the user had stored opens in By project, and only One list stays", () => {
	const view = (stored: unknown) => {
		const { isClean, cleanLayout } = migrateFleetSettings(stored);
		return isClean && cleanLayout;
	};
	expect(view({ isClean: false, cleanLayout: "one" })).toBe("projects");
	expect(view({ isClean: true, cleanLayout: "one" })).toBe("projects");
	expect(view({ isClean: true, cleanLayout: "list" })).toBe("list");
	expect(view({ isClean: false, cleanLayout: "list" })).toBe("projects");
	const switches = { showsMacs: true, sticksHeaders: true };
	expect(migrateFleetSettings({ ...switches, cleanFolded: [] })).toEqual({
		...DEFAULT_FLEET_SETTINGS,
		...switches,
	});
});
