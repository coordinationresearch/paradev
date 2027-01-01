import type { Meta, StoryObj } from "@storybook/react-vite";
import type { FleetAction } from "main/lib/fleet-actions";
import { type ComponentProps, useState } from "react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { FleetOpenRow } from "./FleetOpenRow";

const LONG =
	"Compare the blue and the red icon side by side at every size, with the dark and the light menu bar behind each of them";
const action = {
	hostId: "studio",
	workspaceId: "icons",
	id: "7",
	label: LONG,
	terminal: "main",
};

/** The row with a list that opens, as in a strip. */
function Row({ list, ...props }: ComponentProps<typeof FleetOpenRow>) {
	const [isOpen, setOpen] = useState(list.isOpen);
	return <FleetOpenRow {...props} list={{ ...list, isOpen, setOpen }} />;
}

const item = (id: string, label: string, rest: Partial<FleetAction> = {}) => ({
	...action,
	id,
	label,
	...rest,
});
const THREE = [
	item("1", "Compare the two icons side by side"),
	item("2", "Sign in to the sample console"),
	item("3", "Read the sample report"),
];
const listed = (items: FleetAction[], isOpen: boolean) => ({
	action: items[0] ?? action,
	list: {
		items,
		hasKey: true,
		hasWordsKey: false,
		isOpen,
		words: null,
		setOpen: fn(),
	},
});

const meta = {
	component: FleetOpenRow,
	decorators: [
		(Story) => (
			<div className="relative mt-24 w-[640px] max-w-full">
				<Story />
			</div>
		),
	],
	args: {
		...listed([action], false),
		isAimed: () => true,
		isTerminal: () => false,
		findPane: () => null,
		onSendWords: fn(),
		onCloseWords: fn(),
		onReturnFocus: fn(),
	},
	render: (args) => <Row {...args} />,
} satisfies Meta<typeof FleetOpenRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const LongLabel: Story = {
	play: async ({ canvasElement }) => {
		const row = within(canvasElement).getByRole("button");
		await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
		await userEvent.hover(row);
		await expect(await screen.findByRole("tooltip")).toHaveTextContent(LONG);
	},
};

/** Over the chat's message box. */
export const Pill: Story = {
	args: { isPill: true },
	play: async ({ canvas }) => {
		const pill = canvas.getByRole("button");
		await expect(pill.scrollWidth).toBeLessThanOrEqual(pill.clientWidth);
		await userEvent.hover(pill);
		const name = await screen.findByRole("tooltip");
		await expect(name).toHaveTextContent(LONG);
		await expect(name).toHaveTextContent("⌃⌥O");
	},
};

/** It lists them, as wide as the row it's in. */
export const PillOfThree: Story = {
	args: { ...listed(THREE, false), isPill: true },
	play: async ({ canvas, canvasElement }) => {
		const pill = canvas.getByRole("button");
		await expect(pill).toHaveTextContent("+2");
		await userEvent.click(pill);
		const lines = canvasElement.querySelectorAll("[data-fleet-action-line]");
		await expect(lines).toHaveLength(3);
		const list = canvasElement.querySelector("ul")?.getBoundingClientRect();
		await expect(list?.bottom).toBeLessThanOrEqual(
			pill.getBoundingClientRect().top,
		);
		await expect(list?.left).toBe(pill.getBoundingClientRect().left);
	},
};

/** ⌃⌥O opens nothing here now. */
export const WithoutKey: Story = {
	args: {
		list: {
			items: [action],
			hasKey: false,
			hasWordsKey: false,
			isOpen: false,
			words: null,
			setOpen: fn(),
		},
	},
	play: async ({ canvas, canvasElement }) => {
		await expect(canvasElement.querySelector("[data-fleet-keys]")).toBeNull();
		await expect(canvas.getByText(LONG)).toBeVisible();
	},
};

export const NarrowPane: Story = {
	decorators: [
		(Story) => (
			<div className="relative mt-24 w-48">
				<Story />
			</div>
		),
	],
	play: async ({ canvasElement }) => {
		const row = within(canvasElement).getByRole("button");
		await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
		await expect(row.getBoundingClientRect().height).toBe(28);
		await expect(within(row).getByText("Open")).toBeVisible();
	},
};

const list = (canvasElement: HTMLElement) =>
	within(canvasElement).getByRole("list");

export const ThreeClosed: Story = {
	args: listed(THREE, false),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByText("Open 3")).toBeVisible();
		await expect(canvas.queryByRole("list")).toBeNull();
		const toggle = canvas.getByRole("button", { expanded: false });
		await userEvent.click(toggle);
		await expect(list(canvasElement)).toBeVisible();
		toggle.focus();
		await userEvent.tab();
		await expect(
			canvas.getByRole("button", { name: THREE[0]?.label }),
		).toHaveFocus();
		await userEvent.click(toggle);
		await expect(canvas.queryByRole("list")).toBeNull();
	},
};

export const ThreeOpen: Story = {
	args: listed(THREE, true),
	play: async ({ canvasElement }) => {
		const box = list(canvasElement);
		await expect(box.clientHeight).toBe(84);
		await expect(box.scrollHeight).toBe(84);
		// The names start where the row's own word does.
		const canvas = within(canvasElement);
		const left = (text: string) =>
			canvas.getByText(text).getBoundingClientRect().left;
		await expect(left("Read the sample report")).toBe(left("Open 3"));
	},
};

/** A name that fits needs no tooltip, and a cut one shows whole over the list. */
export const NameTooltips: Story = {
	args: listed([...THREE.slice(0, 2), item("5", LONG)], true),
	// The tabs leave this much room over a terminal.
	decorators: [
		(Story) => (
			<div className="pt-24">
				<Story />
			</div>
		),
	],
	play: async ({ canvasElement }) => {
		const line = (name: string) =>
			within(canvasElement).getByRole("button", { name });
		await userEvent.hover(line("Sign in to the sample console"));
		await new Promise((resolve) => setTimeout(resolve, 100));
		await expect(screen.queryByRole("tooltip")).toBeNull();
		await userEvent.hover(line(LONG));
		await expect(await screen.findByRole("tooltip")).toHaveTextContent(LONG);
		const tip = document.querySelector('[data-slot="tooltip-content"]');
		await waitFor(() =>
			expect(tip?.getBoundingClientRect().bottom).toBeLessThanOrEqual(
				list(canvasElement).getBoundingClientRect().top,
			),
		);
	},
};

const slot = {
	items: THREE,
	hasWordsKey: false,
	isOpen: true,
	words: null,
	setOpen: fn(),
};
/** ⌃⌥O opens nothing, so the checks alone have room before the names. */
export const ThreeOpenWithoutKey: Story = {
	args: {
		action: THREE[0],
		list: { ...slot, hasKey: false },
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const left = (text: string) =>
			canvas.getByText(text).getBoundingClientRect().left;
		await expect(left("Read the sample report")).toBe(left("Open 3"));
	},
};

export const FiveScrolling: Story = {
	args: listed(
		[...THREE, item("4", "Approve the sample draft"), item("5", LONG)],
		true,
	),
	play: async ({ canvasElement }) => {
		const box = list(canvasElement);
		await expect(box.clientHeight).toBe(84);
		await expect(box.scrollHeight).toBe(140);
	},
};

export const OneOpenedOneDone: Story = {
	args: listed(
		[
			...THREE.slice(0, 2),
			item("3", "Read the sample report", { isOpened: true }),
			item("4", "Approve the sample draft", { isDone: true }),
		],
		true,
	),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const opened = canvas.getByRole("button", { name: /^Opened/ });
		const done = canvas.getByRole("button", { name: /^Done/ });
		await expect(opened).toHaveStyle({ opacity: 1 });
		await expect(done).toHaveStyle({ opacity: 0.5 });
		done.scrollIntoView({ block: "nearest" });
	},
};

export const NarrowList: Story = {
	args: listed([item("1", LONG), ...THREE.slice(1)], true),
	decorators: NarrowPane.decorators,
	play: async ({ canvasElement }) => {
		for (const button of within(canvasElement).getAllByRole("button")) {
			await expect(button.scrollWidth).toBeLessThanOrEqual(button.clientWidth);
			await expect(button.clientHeight).toBeLessThanOrEqual(32);
		}
	},
};
