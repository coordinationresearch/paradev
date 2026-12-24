import { beforeEach, describe, expect, test } from "bun:test";
import type {
	FleetPageSummary,
	FleetPagesAnswer,
} from "shared/types/fleet-pages";
import { matchingPrivatePages, PrivatePageList } from "./privatePageList";

const pageOf = (title: string): FleetPageSummary => ({
	page: `fp-${title}`,
	title,
	latest: 1,
	updatedAt: null,
});
const listed = (...titles: string[]) => ({
	ok: true as const,
	value: titles.map(pageOf),
});
type Answer = FleetPagesAnswer<FleetPageSummary[]>;

let asked: { workspaceId: string; answer: (answer: Answer) => void }[];
const client = {
	list: (workspaceId: string) =>
		new Promise<Answer>((answer) => asked.push({ workspaceId, answer })),
};
let list: PrivatePageList;
const titles = () => list.store.getState().pages?.map((page) => page.title);

beforeEach(() => {
	asked = [];
	list = new PrivatePageList(client, "demo");
});

describe("answers in reverse", () => {
	test("an older list doesn't replace a newer one", async () => {
		const looks = [list.refresh(), list.refresh()];
		asked[1]?.answer(listed("New"));
		await looks[1];
		asked[0]?.answer(listed("Old"));
		await looks[0];
		expect(titles()).toEqual(["New"]);
	});

	test("an older list brings no title back once private pages are off", async () => {
		const looks = [list.refresh(), list.refresh()];
		asked[1]?.answer({ ok: false, code: "disabled" });
		await looks[1];
		asked[0]?.answer(listed("Old"));
		await looks[0];
		expect(list.store.getState()).toEqual({ pages: null, failed: false });
	});

	test("a list that answers after its workspace was left is dropped", async () => {
		const look = list.refresh();
		list.forget();
		asked[0]?.answer(listed("Left"));
		await look;
		expect(list.store.getState().pages).toBeNull();
	});
});

test("a failed look keeps the last list and says so", async () => {
	const first = list.refresh();
	asked[0]?.answer(listed("Plan"));
	await first;
	const second = list.refresh();
	asked[1]?.answer({ ok: false, code: "unreachable" });
	await second;
	expect(titles()).toEqual(["Plan"]);
	expect(list.store.getState().failed).toBe(true);
});

test("the filter matches part of a title in any case", () => {
	const pages = [pageOf("Launch plan"), pageOf("Budget")];
	expect(matchingPrivatePages(pages, " PLAN ")).toEqual([pages[0] as never]);
	expect(matchingPrivatePages(pages, "  ")).toEqual(pages);
});
