import { describe, expect, test } from "bun:test";
import { makeProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/testProjectFixtures";
import {
	FLEET_HIDDEN,
	FLEET_INACTIVE,
	hiddenTierProjects,
	leaveInactive,
	moveProjectToTier,
	orderProjectsByTier,
	tierDropOrder,
} from "./projectTiers";

const START = { isHidden: false, isCollapsed: false, groupId: null };

function store(row: Partial<{ [K in keyof typeof START]: unknown }> = {}) {
	const rows = new Map([["p", { ...START, ...row }]]);
	const collections = {
		sidebarProjects: {
			get: (id: string) => rows.get(id),
			update: (id: string, write: (draft: object) => void) => {
				const draft = { ...(rows.get(id) as typeof START) };
				write(draft);
				rows.set(id, draft);
			},
		},
	} as unknown as Parameters<typeof moveProjectToTier>[0];
	return { collections, row: () => rows.get("p") };
}

describe("orderProjectsByTier", () => {
	const project = (id: string, groupId: string | null) =>
		makeProject({ id, name: id, groupId });

	test.each([
		["no sections", [], ["work", "plain", "idle"]],
		["a section", [{ id: "work" }], ["work", "plain", "idle"]],
	])("with %s, Inactive comes last and keeps its tier", (_, groups, order) => {
		const ordered = orderProjectsByTier(
			[
				project("idle", FLEET_INACTIVE),
				project("work", "work"),
				project("plain", null),
			],
			groups,
		);
		expect(ordered.map((entry) => entry.id)).toEqual(order);
		expect(ordered.at(-1)?.groupId).toBe(FLEET_INACTIVE);
	});
});

test("hidden rows sort by name in the Hidden tier", () => {
	const rows = hiddenTierProjects(
		["Snap", "brain"].map((name) => ({
			id: name,
			name,
			iconUrl: null,
			color: null,
		})),
	);
	expect(rows.map((row) => row.name)).toEqual(["brain", "Snap"]);
	expect(rows.every((row) => row.groupId === FLEET_HIDDEN)).toBe(true);
});

describe("tierDropOrder", () => {
	const hidden = new Set(["h1", "h2"]);
	test.each([
		["out of Hidden", "h1", null, ["h1", "a", "b"]],
		["into Hidden", "a", FLEET_HIDDEN, ["b"]],
		["among the shown", "b", null, ["a", "b"]],
	])("a drop %s saves no hidden place", (_, projectId, groupId, saved) => {
		expect(
			tierDropOrder(["h1", "a", "b", "h2"], hidden, { projectId, groupId }),
		).toEqual(saved);
	});
});

describe("moveProjectToTier", () => {
	test("Hidden keeps the section, so showing it again returns it there", () => {
		const { collections, row } = store({ groupId: FLEET_INACTIVE });
		moveProjectToTier(collections, "p", FLEET_HIDDEN);
		expect(row()).toEqual({
			...START,
			isHidden: true,
			groupId: FLEET_INACTIVE,
		} as never);
	});

	test("Hidden to Inactive shows it, folded", () => {
		const { collections, row } = store({ isHidden: true });
		moveProjectToTier(collections, "p", FLEET_INACTIVE);
		expect(row()).toEqual({
			isHidden: false,
			isCollapsed: true,
			groupId: FLEET_INACTIVE,
		} as never);
	});

	test("a reorder inside Inactive leaves an open project open", () => {
		const { collections, row } = store({ groupId: FLEET_INACTIVE });
		moveProjectToTier(collections, "p", FLEET_INACTIVE);
		expect(row()?.isCollapsed).toBe(false);
	});
});

describe("leaveInactive", () => {
	test.each([
		["an Inactive project goes to Projects", FLEET_INACTIVE, null],
		["a project in the user's own section stays", "work", "work"],
	])("%s", (_, from, to) => {
		const { collections, row } = store({ groupId: from });
		leaveInactive(collections, "p");
		expect(row()?.groupId).toBe(to as never);
	});
});
