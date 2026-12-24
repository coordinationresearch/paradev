import { describe, expect, test } from "bun:test";
import type { SidebarCardEntry } from "renderer/components/SidebarCardSlot";
import { fleetSidebarCards } from "./sidebarCards";

const card = (id: string): SidebarCardEntry => ({
	id,
	title: id,
	onDismiss: () => {},
});
const ids = (entries: (SidebarCardEntry | null)[]) =>
	fleetSidebarCards(entries).map((entry) => entry?.id ?? null);

describe("fleetSidebarCards", () => {
	test("keeps a failed payment and a project's setup script", () => {
		expect(ids([card("payment-failed"), card("setup-script:p1")])).toEqual([
			"payment-failed",
			"setup-script:p1",
		]);
	});

	test("drops the promo, release notes, hiring and an unknown card", () => {
		expect(
			ids([
				card("pro-getting-started"),
				card("release-notes-2.0.20"),
				card("hiring"),
				card("something-new"),
			]),
		).toEqual([null, null, null, null]);
	});

	test("passes null through and keeps each slot's place", () => {
		expect(ids([null, card("hiring"), card("payment-failed"), null])).toEqual([
			null,
			null,
			"payment-failed",
			null,
		]);
	});
});
