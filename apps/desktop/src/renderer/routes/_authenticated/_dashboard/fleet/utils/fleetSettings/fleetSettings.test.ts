import { expect, test } from "bun:test";
import {
	DEFAULT_FLEET_SETTINGS,
	mergeFleetSettings,
	migrateFleetSettings,
	useFleetSettings,
} from "./fleetSettings";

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

test("choices kept before the user could close a project still read", () => {
	const cleanChoices = {
		always: ["done", "running"],
		stages: { memo: { done: false } },
		isWhole: false,
		exceptions: ["core"],
	};
	expect(
		mergeFleetSettings(
			{ showsMacs: true, cleanChoices },
			DEFAULT_FLEET_SETTINGS,
		),
	).toEqual({
		...DEFAULT_FLEET_SETTINGS,
		showsMacs: true,
		cleanChoices: {
			...cleanChoices,
			folded: [],
			foldedBefore: [],
			priority: [],
		},
	} as never);
	expect(mergeFleetSettings(undefined, DEFAULT_FLEET_SETTINGS)).toEqual(
		DEFAULT_FLEET_SETTINGS,
	);
});

test("a section is shown or hidden in the view the user's in, and One list keeps Queue", () => {
	useFleetSettings.setState(DEFAULT_FLEET_SETTINGS);
	const { toggleSection, pickView } = useFleetSettings.getState();
	const sections = () => useFleetSettings.getState().sections;
	expect(sections().projects).toEqual(["queue"]);
	toggleSection("recent");
	toggleSection("queue");
	pickView("list");
	toggleSection("queue");
	pickView("all");
	toggleSection("recent");
	expect(sections()).toEqual({
		projects: ["recent"],
		list: ["queue"],
		all: ["queue"],
	});
	useFleetSettings.setState(DEFAULT_FLEET_SETTINGS);
});

test("rows are compact until the user picks another height", () => {
	expect(migrateFleetSettings(undefined).rowHeight).toBe("compact");
	useFleetSettings.getState().setRowHeight("normal");
	expect(useFleetSettings.getState().rowHeight).toBe("normal");
	useFleetSettings.setState(DEFAULT_FLEET_SETTINGS);
});

test("everything is glass until the user picks another translucency", () => {
	expect(migrateFleetSettings(undefined).translucency).toBe("max");
	useFleetSettings.getState().setTranslucency("low");
	expect(useFleetSettings.getState().translucency).toBe("low");
	useFleetSettings.setState(DEFAULT_FLEET_SETTINGS);
});
