import { afterEach, describe, expect, jest, mock, test } from "bun:test";
import type {
	FleetPageSummary,
	FleetPagesAnswer,
} from "shared/types/fleet-pages";
import { FleetPageSession, fleetPageSessions } from "../fleetPageSession";
import { PrivatePageTitles } from "./privatePageTitles";

const PAGE = `fp-${"a".repeat(32)}`;
const row = (title: string): FleetPageSummary => ({
	page: PAGE,
	title,
	latest: 1,
	updatedAt: null,
});

function titlesWith(first: FleetPagesAnswer<FleetPageSummary[]>) {
	const service = { answer: first, asked: [] as string[] };
	const titles = new PrivatePageTitles({
		list: async (workspaceId) => {
			service.asked.push(workspaceId);
			return service.answer;
		},
	});
	return { service, titles };
}
const settled = async () => {
	for (let i = 0; i < 10; i++) await Promise.resolve();
};
const listed = (title: string) => ({ ok: true as const, value: [row(title)] });

afterEach(() => {
	fleetPageSessions.setState({}, true);
	jest.useRealTimers();
});

describe("a private page tab's title", () => {
	test("comes from the list while the page hasn't been opened", async () => {
		const { titles } = titlesWith(listed("Invented plan"));
		const source = titles.of("demo", "pane-1", PAGE);
		expect(source.getSnapshot()).toBeUndefined();
		const onChange = mock();
		const leave = source.subscribe(onChange);
		await settled();
		expect(onChange).toHaveBeenCalled();
		expect(source.getSnapshot()).toBe("Invented plan");
		leave();
	});

	test("is the version on screen's own once it's open, and none once it's off", async () => {
		const { titles } = titlesWith(listed("Newest title"));
		const source = titles.of("demo", "pane-1", PAGE);
		const onChange = mock();
		const leave = source.subscribe(onChange);
		await settled();
		const session = new FleetPageSession({} as never, {
			workspaceId: "demo",
			page: PAGE,
		});
		fleetPageSessions.setState({ "pane-1": session });
		onChange.mockClear();
		session.store.setState({
			phase: "ready",
			view: {
				id: "view-1",
				title: "Older title",
				url: "about:blank",
				revision: 1,
				publish: "pub-1",
			},
		});
		expect(onChange).toHaveBeenCalled();
		expect(source.getSnapshot()).toBe("Older title");
		session.store.setState({ phase: "off", view: null });
		expect(source.getSnapshot()).toBeUndefined();
		leave();
	});

	test("leaves out the emoji its icon shows", async () => {
		const { titles } = titlesWith(listed("🎛️ Invented plan"));
		const leave = titles.of("demo", "pane-1", PAGE).subscribe(() => {});
		await settled();
		expect(titles.of("demo", "pane-1", PAGE).getSnapshot()).toBe(
			"Invented plan",
		);
		expect(titles.whole("demo", "pane-1", PAGE).getSnapshot()).toBe(
			"🎛️ Invented plan",
		);
		leave();
	});

	test("goes when private pages are turned off", async () => {
		jest.useFakeTimers();
		const { service, titles } = titlesWith(listed("Invented plan"));
		const source = titles.of("demo", "pane-1", PAGE);
		const leave = source.subscribe(() => {});
		await settled();
		service.answer = { ok: false, code: "disabled" } as never;
		jest.advanceTimersByTime(60_000);
		await settled();
		expect(source.getSnapshot()).toBeUndefined();
		leave();
	});

	test("survives a tab taking hold again, and is forgotten after the last leaves", async () => {
		jest.useFakeTimers();
		const { service, titles } = titlesWith(listed("Invented plan"));
		const source = titles.of("demo", "pane-1", PAGE);
		const first = source.subscribe(() => {});
		await settled();
		first();
		const second = titles.of("demo", "pane-1", PAGE).subscribe(() => {});
		jest.advanceTimersByTime(6_000);
		expect(source.getSnapshot()).toBe("Invented plan");
		expect(service.asked).toEqual(["demo"]);
		second();
		jest.advanceTimersByTime(6_000);
		expect(source.getSnapshot()).toBeUndefined();
		jest.advanceTimersByTime(120_000);
		expect(service.asked).toEqual(["demo"]);
	});

	test("never shows another workspace's", async () => {
		const { titles } = titlesWith(listed("Invented plan"));
		const leave = titles.of("demo", "pane-1", PAGE).subscribe(() => {});
		await settled();
		expect(titles.of("other", "pane-2", PAGE).getSnapshot()).toBeUndefined();
		leave();
	});
});
