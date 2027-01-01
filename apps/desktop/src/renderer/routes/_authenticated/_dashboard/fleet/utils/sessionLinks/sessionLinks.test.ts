import { describe, expect, test } from "bun:test";
import type { TurnGroup } from "@superset/chat/core";
import type { Item } from "@superset/chat/protocol";
import type { FleetLink } from "shared/types/fleet-links";
import { linkCards, linkedSessions, withLinkCards } from "./sessionLinks";

const MINUTE = 60_000;
const link = (
	from: string,
	to: string,
	kind: FleetLink["kind"],
	minute: number,
	text = "",
): FleetLink => ({ from, to, kind, at: minute * MINUTE, text });

describe("linkedSessions", () => {
	test("links both sides of a mention or a message, the newest first", () => {
		const links = [
			link("here", "a", "mention", 1),
			link("b", "here", "message", 2),
			link("a", "other", "message", 3),
		];
		expect(linkedSessions(links, "here")).toEqual(["b", "a"]);
		expect(linkedSessions(links, "a")).toEqual(["other", "here"]);
	});

	test("a look or a named session links only the side that did it", () => {
		const links = [link("here", "a", "read", 1), link("here", "b", "named", 2)];
		expect(linkedSessions(links, "here")).toEqual(["b", "a"]);
		expect(linkedSessions(links, "a")).toEqual([]);
	});

	test("one it talked with stays before those named since", () => {
		const links = [
			link("here", "a", "message", 1),
			link("here", "b", "named", 2),
			link("here", "a", "named", 3),
			link("here", "c", "named", 4),
		];
		expect(linkedSessions(links, "here")).toEqual(["a", "c", "b"]);
	});
});

describe("linkCards", () => {
	test("puts the user's mention there and the message after it on one card", () => {
		const links = [
			link("a", "here", "mention", 1, "check it"),
			link("a", "here", "read", 1),
			link("a", "here", "message", 2, "use red"),
			link("here", "a", "message", 30, "done"),
		];
		expect(
			linkCards(links, "here").map(({ sessionId, lines }) => [
				sessionId,
				lines.map(({ kind, text }) => `${kind}: ${text}`),
			]),
		).toEqual([
			["a", ["owner: check it", "in: use red"]],
			["a", ["out: done"]],
		]);
	});

	test("leaves the user's own mention here to the user's message", () => {
		expect(linkCards([link("here", "a", "mention", 1)], "here")).toEqual([]);
	});
});

describe("withLinkCards", () => {
	const item = (id: string, minute: number, kind = "agent_message"): Item => ({
		id,
		kind,
		startedAtMs: minute * MINUTE,
	});
	const group = (turnId: string, ...items: Item[]): TurnGroup => ({
		turn: null,
		turnId,
		entries: items.map((each) => ({ kind: "item", item: each })),
	});
	const ids = (groups: TurnGroup[]) =>
		groups.map(({ entries }) =>
			entries.map((entry) => (entry.kind === "item" ? entry.item.id : "run")),
		);
	const groups = [
		group("1", item("ask", 10, "user_message"), item("reply", 14)),
		group("2", item("next", 20, "user_message")),
	];
	const cardAt = (minute: number) =>
		linkCards([link("a", "here", "message", minute, "hi")], "here");

	test("puts a card between what was said before and after it", () => {
		const id = `fleet-link:a:${12 * MINUTE}`;
		expect(ids(withLinkCards(groups, cardAt(12), true))).toEqual([
			["ask", id, "reply"],
			["next"],
		]);
	});

	test("puts one from between two turns at the end of the first", () => {
		const id = `fleet-link:a:${16 * MINUTE}`;
		expect(ids(withLinkCards(groups, cardAt(16), true))[0]).toEqual([
			"ask",
			"reply",
			id,
		]);
	});

	test("leaves out one from before the first turn, and keeps the same turns", () => {
		expect(withLinkCards(groups, cardAt(7), true)).toBe(groups);
		expect(withLinkCards(groups, cardAt(4), false)).toBe(groups);
	});

	test("shows what was said just before a whole chat began", () => {
		expect(ids(withLinkCards(groups, cardAt(7), false))[0]).toEqual([
			`fleet-link:a:${7 * MINUTE}`,
			"ask",
			"reply",
		]);
	});

	test("shows one that began before the first turn and went on into it", () => {
		const cards = linkCards(
			[
				link("a", "here", "message", 8, "hi"),
				link("a", "here", "message", 11, "and"),
			],
			"here",
		);
		expect(ids(withLinkCards(groups, cards, true))[0]).toEqual([
			`fleet-link:a:${8 * MINUTE}`,
			"ask",
			"reply",
		]);
	});
});
