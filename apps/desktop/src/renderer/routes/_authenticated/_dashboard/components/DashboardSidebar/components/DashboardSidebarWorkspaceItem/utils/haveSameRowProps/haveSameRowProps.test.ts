import { describe, expect, test } from "bun:test";
import { haveSameRowProps } from "./haveSameRowProps";

const onHoverCardOpen = () => {};
const workspace = {
	id: "w1",
	name: "Speedup (5m)",
	lastActivityAt: 1,
	createdAt: new Date(0),
	pullRequest: { number: 1, checks: [{ name: "Test", status: "pending" }] },
};
const props = { workspace, pinnedContext: workspace, onHoverCardOpen };

describe("haveSameRowProps", () => {
	test("a copy of the same session is the same row", () => {
		const copy = structuredClone(workspace);
		expect(
			haveSameRowProps(props, {
				...props,
				workspace: copy,
				pinnedContext: copy,
			}),
		).toBe(true);
	});

	test.each([
		["its name", { name: "Speedup (6m)" }],
		["its last activity", { lastActivityAt: 2 }],
		["its date", { createdAt: new Date(1) }],
		[
			"a check of its pull request",
			{
				pullRequest: {
					number: 1,
					checks: [{ name: "Test", status: "success" }],
				},
			},
		],
	])("a change to %s is a new row", (_, change) => {
		expect(
			haveSameRowProps(props, {
				...props,
				workspace: { ...workspace, ...change },
			}),
		).toBe(false);
	});

	test("a new handler and a prop that came or went are a new row", () => {
		expect(
			haveSameRowProps(props, { ...props, onHoverCardOpen: () => {} }),
		).toBe(false);
		expect(
			haveSameRowProps<object>(props, { ...props, isSelected: true }),
		).toBe(false);
		expect(
			haveSameRowProps<object>({ ...props, isSelected: true }, props),
		).toBe(false);
	});
});
