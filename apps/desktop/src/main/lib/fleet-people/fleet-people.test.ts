import { expect, test } from "bun:test";
import { readFleetPeople } from "./fleet-people";

test("lists each person once, the closest Circle first", async () => {
	const circles: Record<string, [string, string][]> = {
		"best-friends": [["p1", "Ana Ruiz"]],
		"close-friends": [["p2", " Ben Ito "]],
		friends: [
			["p1", "Ana Ruiz"],
			["p3", " "],
		],
		acquaintances: [["p4", "Cleo Park"]],
	};
	const people = await readFleetPeople(async (circle) =>
		JSON.stringify({
			ok: true,
			people: (circles[circle] ?? []).map(([personID, name]) => ({
				personID,
				name,
			})),
		}),
	);
	expect(people).toEqual([
		{ id: "p1", name: "Ana Ruiz" },
		{ id: "p2", name: "Ben Ito" },
		{ id: "p4", name: "Cleo Park" },
	]);
});

test("throws when the app isn't there to ask", async () => {
	const asked = readFleetPeople(() => Promise.reject(new Error("no the app")));
	await expect(asked).rejects.toThrow("no the app");
});
