import { describe, expect, test } from "bun:test";
import { parseSaid } from "./read-said";

describe("parseSaid", () => {
	test("gives each workspace's words with the time in ms", () => {
		const output =
			'{"v": 1, "rows": {"ab-12": {"kind": "stop", "at": 1798000000.5, "line": "Done: shipped.", "asked": "ship it", "asked_at": 1797999000}}}\n';
		expect(parseSaid(output)).toEqual({
			"ab-12": {
				kind: "stop",
				at: 1798000000500,
				line: "Done: shipped.",
				asked: "ship it",
				askedAt: 1797999000000,
			},
		});
	});

	test("keeps the questions of a reply that waits on the user", () => {
		const asks = [{ n: 5, title: "The row", body: "Name only?", rec: "Yes." }];
		const row = { kind: "stop", at: 1, line: "Grill: Q1?", asked: "" };
		const output = JSON.stringify({
			v: 1,
			rows: {
				ab: {
					...row,
					asked_at: null,
					asks,
					session: "s1",
					unverified: "the phone",
				},
			},
		});
		expect(parseSaid(output)).toEqual({
			ab: {
				...row,
				kind: "stop",
				at: 1000,
				asks,
				session: "s1",
				unverified: "the phone",
			},
		});
	});

	test("keeps the sites a reply links, and drops an address that isn't one", () => {
		const row = { kind: "stop", at: 1, line: "Done: up.", asked: "" };
		const said = (url: string) =>
			parseSaid(
				JSON.stringify({
					v: 1,
					rows: {
						ab: { ...row, asked_at: null, links: [{ title: "A", url }] },
					},
				}),
			).ab?.links;
		expect(said("https://a.example.com/")).toEqual([
			{ title: "A", url: "https://a.example.com/" },
		]);
		expect(said("javascript:alert(1)")).toBeUndefined();
	});

	test("an older hook's silence is a failure", () => {
		expect(() => parseSaid("")).toThrow();
	});
});
