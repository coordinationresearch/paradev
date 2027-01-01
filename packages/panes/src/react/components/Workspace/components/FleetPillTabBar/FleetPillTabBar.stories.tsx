import type { Meta, StoryObj } from "@storybook/react-vite";
import { HEADER_MENU_BUTTON_CLASS } from "@superset/ui/lib/header-controls";
import { HEADER_PILL_CLASS } from "@superset/ui/lib/header-pill";
import { ChevronDownIcon, EllipsisIcon, FileTextIcon } from "lucide-react";
import { useEffect, useState } from "react";
import {
	expect,
	fireEvent,
	fn,
	userEvent,
	waitFor,
	within,
} from "storybook/test";
import { createWorkspaceStore } from "../../../../../core/store";
import {
	devTab,
	manyTabs,
	PANES,
	type StoryPaneData,
	severalTabs,
	storyRegistry,
	withPaneContexts,
} from "../../fixtures";
import { FleetPillTabBar } from "./FleetPillTabBar";

const StoryPillTabBar = FleetPillTabBar<StoryPaneData>;

const menuButton = (
	<button
		type="button"
		aria-label="More actions"
		className={HEADER_MENU_BUTTON_CLASS}
	>
		<EllipsisIcon className="size-4" />
	</button>
);

const meta = {
	title: "Panes/FleetPillTabBar",
	component: StoryPillTabBar,
	decorators: [
		(Story, { parameters }) => (
			<div
				data-tab-bar-frame
				className="relative overflow-hidden rounded-md border border-border"
				style={{ width: parameters.tabBarWidth ?? "100%" }}
			>
				<p className="p-3 text-muted-foreground text-sm">
					{"What the row floats over shows between and through its pills. ".repeat(
						12,
					)}
				</p>
				<div className="absolute inset-x-0 top-0 h-[34px]">
					<Story />
				</div>
			</div>
		),
		withPaneContexts,
	],
	args: {
		store: createWorkspaceStore<StoryPaneData>(),
		tabs: severalTabs,
		registry: storyRegistry,
		activeTabId: "tab-store",
		onSelectTab: fn(),
		onCloseTab: fn(),
		onCloseOtherTabs: fn(),
		onCloseAllTabs: fn(),
		onReorderTab: fn(),
		onMovePaneToNewTab: fn(),
		onTabClick: fn(),
		renderTabIcon: () => <FileTextIcon className="size-3.5" />,
		renderTabDetail: (_tab, { isActive }) => (
			<span className="ml-1.5 flex items-center gap-0.5 text-muted-foreground tabular-nums">
				{isActive ? "v2 · 19h" : "3d"}
				{isActive && <ChevronDownIcon className="size-3" />}
			</span>
		),
		renderTabBarTrailing: () => menuButton,
	},
} satisfies Meta<typeof StoryPillTabBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SeveralTabs: Story = {
	play: async ({ args, canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByTitle(PANES.tests.data.title));
		await expect(args.onSelectTab).toHaveBeenCalledWith("tab-tests");
		await expect(args.onTabClick).toHaveBeenLastCalledWith(
			expect.objectContaining({ id: "tab-tests" }),
			{ wasActive: false },
		);
	},
};

export const KeyboardOnTheOpenPage: Story = {
	decorators: [
		(Story) => (
			<div data-keyboard-on-pane className="contents">
				<Story />
			</div>
		),
	],
};

export const NamesWithoutTheWordsTheyShare: Story = {
	args: {
		tabs: severalTabs.map((tab, index) => ({
			...tab,
			titleOverride: `Live lists: ${["plan", "verify", "the test", "the follow-up"][index]}`,
		})),
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(await canvas.findByText("plan")).toBeVisible();
		await expect(canvas.queryByText("Live lists: plan")).toBeNull();
	},
};

export const SomethingNew: Story = {
	args: {
		renderTabAccessory: (tab) =>
			tab.id === "tab-tests" ? (
				<span className="size-1.5 rounded-full bg-blue-500" />
			) : null,
	},
};

export const ManyTabsKeepTheOpenOneInView: Story = {
	parameters: { tabBarWidth: 460 },
	args: { tabs: manyTabs, activeTabId: manyTabs.at(-1)?.id ?? null },
	play: async ({ canvasElement }) => {
		const frame = canvasElement.querySelector("[data-tab-bar-frame]");
		const open = canvasElement.querySelector("[data-tab-active]");
		if (!frame || !open) throw new Error("no open tab");
		await waitFor(() =>
			expect(open.getBoundingClientRect().right).toBeLessThan(
				frame.getBoundingClientRect().right - 40,
			),
		);
	},
};

function LateDetail({ after = 150 }: { after?: number }) {
	const [text, setText] = useState("");
	useEffect(() => {
		const timer = setTimeout(() => setText("v12 · 19h"), after);
		return () => clearTimeout(timer);
	}, [after]);
	return <span className="ml-1.5">{text}</span>;
}

export const AnAgeThatArrivesLateIsInView: Story = {
	parameters: { tabBarWidth: 460 },
	args: {
		tabs: manyTabs,
		activeTabId: manyTabs.at(-1)?.id ?? null,
		renderTabDetail: () => <LateDetail />,
	},
	play: async ({ canvasElement }) => {
		const open = canvasElement.querySelector("[data-tab-active]");
		const scroller = open?.closest(".overflow-x-auto");
		if (!open || !scroller) throw new Error("no open tab");
		await waitFor(() => expect(open).toHaveTextContent("v12 · 19h"));
		await waitFor(() =>
			expect(open.getBoundingClientRect().right).toBeLessThanOrEqual(
				scroller.getBoundingClientRect().right,
			),
		);
	},
};

export const AnAgeThatArrivesMidScrollIsInView: Story = {
	...AnAgeThatArrivesLateIsInView,
	args: {
		...AnAgeThatArrivesLateIsInView.args,
		renderTabDetail: () => <LateDetail after={30} />,
	},
};

export const ScrolledAwayStaysPut: Story = {
	...AnAgeThatArrivesLateIsInView,
	args: {
		...AnAgeThatArrivesLateIsInView.args,
		renderTabDetail: () => <LateDetail after={1200} />,
	},
	play: async ({ canvasElement }) => {
		const open = canvasElement.querySelector("[data-tab-active]");
		const scroller = open?.closest(".overflow-x-auto");
		if (!open || !scroller) throw new Error("no open tab");
		await new Promise((done) =>
			scroller.addEventListener("scrollend", done, { once: true }),
		);
		fireEvent.wheel(scroller, { deltaX: -2000 });
		scroller.scrollTo({ left: 0, behavior: "instant" });
		await waitFor(() => expect(open).toHaveTextContent("v12 · 19h"), {
			timeout: 2000,
		});
		await expect(scroller.scrollLeft).toBe(0);
	},
};

const shownTabs = (root: HTMLElement) => [
	...root.querySelectorAll("[data-tab-slot]:not([data-folded])"),
];

export const TheRestInAMenu: Story = {
	parameters: { tabBarWidth: 460 },
	args: {
		tabs: manyTabs,
		activeTabId: manyTabs.at(-1)?.id ?? null,
		foldsTabs: true,
	},
	play: async ({ args, canvasElement }) => {
		const canvas = within(canvasElement);
		const more = await canvas.findByRole("button", { name: /earlier/ });
		const slots = shownTabs(canvasElement);
		const shown = slots.length;
		await expect(more).toHaveTextContent(`${manyTabs.length - shown} earlier`);
		await expect(more.getBoundingClientRect().right).toBeLessThanOrEqual(
			slots[0]?.getBoundingClientRect().left ?? 0,
		);
		const frame = canvasElement.querySelector("[data-tab-bar-frame]");
		await expect(slots.at(-1)?.getBoundingClientRect().right).toBeLessThan(
			frame?.getBoundingClientRect().right ?? 0,
		);
		await userEvent.click(more);
		const items = await within(document.body).findAllByRole("menuitem");
		await expect(items).toHaveLength(manyTabs.length - shown);
		await userEvent.click(items.at(-1) as HTMLElement);
		await expect(args.onSelectTab).toHaveBeenCalledWith(manyTabs[0]?.id);
	},
};

export const TheRestInAMenuOpened: Story = {
	...TheRestInAMenu,
	play: async ({ canvasElement }) => {
		await userEvent.click(
			await within(canvasElement).findByRole("button", { name: /earlier/ }),
		);
		await within(document.body).findAllByRole("menuitem");
	},
};

export const AnOldTabOpenTakesTheFirstPlace: Story = {
	...TheRestInAMenu,
	args: { ...TheRestInAMenu.args, activeTabId: manyTabs[0]?.id ?? null },
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(
				shownTabs(canvasElement)[0]?.querySelector("[data-tab-active]"),
			).toBeVisible(),
		);
		await expect(shownTabs(canvasElement).at(-1)).toHaveAttribute(
			"data-tab-slot",
			String(manyTabs.length - 1),
		);
	},
};

export const NoMenuWhenAllFit: Story = {
	args: { foldsTabs: true },
	play: async ({ canvasElement }) => {
		await expect(shownTabs(canvasElement)).toHaveLength(severalTabs.length);
		await expect(
			canvasElement.querySelector("[data-folded-tabs]"),
		).not.toBeVisible();
	},
};

export const LoneTabHidden: Story = {
	args: {
		tabs: [devTab],
		activeTabId: "tab-dev",
		hidesTabs: (tabs) => tabs.length === 1,
		renderTabBarLeading: () => (
			<div className={HEADER_PILL_CLASS}>
				<span className="px-2.5 font-medium text-[13px]">Top bar</span>
			</div>
		),
	},
	play: async ({ canvasElement }) => {
		await expect(canvasElement.querySelector("[data-tab-slot]")).toBeNull();
	},
};

export const TabsStopBeforeTheMiddle: Story = {
	parameters: { tabBarWidth: 520 },
	args: {
		tabs: manyTabs,
		activeTabId: manyTabs[0]?.id ?? null,
		renderTabBarLeading: () => <span hidden data-clears-center="" />,
	},
	play: async ({ canvasElement }) => {
		const pill = canvasElement.querySelector(".overflow-x-auto");
		const bar = pill?.closest(".group\\/root-tabs");
		if (!pill || !bar) throw new Error("no tabs");
		const { left, width } = bar.getBoundingClientRect();
		await expect(pill.getBoundingClientRect().right).toBeLessThanOrEqual(
			left + width / 2 - 32,
		);
	},
};
