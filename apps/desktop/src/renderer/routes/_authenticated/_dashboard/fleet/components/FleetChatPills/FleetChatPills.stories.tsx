import type { Meta, StoryObj } from "@storybook/react-vite";
import { cn } from "@superset/ui/utils";
import type { FleetAction } from "main/lib/fleet-actions";
import { useState } from "react";
import { createPortal } from "react-dom";
import type { FleetLink } from "shared/types/fleet-links";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import {
	FLEET_CHAT_MARK_CLASSNAME,
	FLEET_CHAT_WIDTH_CLASSNAME,
	FLEET_GLASS_CLASSNAME,
} from "../FleetChatBox";
import { LinkedSessionsFrame } from "../FleetLinkedSessions/storybook/LinkedSessionsFrame";
import { FleetOpenRow } from "../FleetOpenRow";
import { FleetChatPills } from "./FleetChatPills";

const HERE = "here";
const LINKS: FleetLink[] = ["icons", "refunds"].map((to, index) => ({
	from: HERE,
	to,
	at: index * 60_000,
	kind: "mention",
	text: "",
}));
const item = (id: string, label: string, kind: string): FleetAction => ({
	hostId: "studio",
	workspaceId: HERE,
	id,
	label,
	kind,
	terminal: "main",
});
const TEXT = item("1", "Send the text to Maya", "memo");
const LONG = item(
	"4",
	"Read the text to Maya and press Send, or edit it",
	"memo",
);
const THREE = [
	TEXT,
	item("2", "Compare the two icons side by side at every size", "page"),
	item("3", "Sign in to the sample console", "core"),
];

function Chat({
	items,
	links,
	width,
	height = 256,
	draft = "Reply",
	agentsWidth = 0,
	changesWidth = 0,
	workspaceId = HERE,
}: {
	items: FleetAction[];
	links: FleetLink[];
	width: number;
	height?: number;
	draft?: string;
	agentsWidth?: number;
	changesWidth?: number;
	workspaceId?: string;
}) {
	const [slot, setSlot] = useState<HTMLElement | null>(null);
	const [agents, setAgents] = useState<HTMLElement | null>(null);
	const [changes, setChanges] = useState<HTMLElement | null>(null);
	const [isOpen, setOpen] = useState(false);
	const [action] = items;
	return (
		<LinkedSessionsFrame links={links}>
			<section
				className="relative flex flex-col justify-end gap-2 bg-background px-3 pb-3"
				style={{ width, height }}
			>
				<FleetChatPills
					itemRef={setSlot}
					agentsRef={setAgents}
					changesRef={setChanges}
					workspaceId={workspaceId}
					isActive
				/>
				<div className={cn("flex w-full gap-2", FLEET_CHAT_WIDTH_CLASSNAME)}>
					<div className={FLEET_CHAT_MARK_CLASSNAME} />
					<textarea
						data-testid="box"
						defaultValue={draft}
						className={cn(
							"field-sizing-content min-w-0 flex-1 resize-none rounded-chat px-3 py-2 text-sm",
							FLEET_GLASS_CLASSNAME,
						)}
					/>
				</div>
				{agents &&
					agentsWidth > 0 &&
					createPortal(
						<button
							type="button"
							data-testid="agents"
							className={cn("h-7 rounded-full", FLEET_GLASS_CLASSNAME)}
							style={{ width: agentsWidth }}
						>
							Agents
						</button>,
						agents,
					)}
				{changes &&
					changesWidth > 0 &&
					createPortal(
						<button
							type="button"
							data-testid="changes"
							className={cn("h-7 rounded-full", FLEET_GLASS_CLASSNAME)}
							style={{ width: changesWidth }}
						>
							Changes
						</button>,
						changes,
					)}
				{slot &&
					action &&
					createPortal(
						<FleetOpenRow
							isPill
							action={action}
							list={{
								items,
								hasKey: true,
								hasWordsKey: false,
								isOpen,
								words: null,
								setOpen,
							}}
							isAimed={() => true}
							isTerminal={() => false}
							findPane={() => slot.closest("section")}
							onSendWords={fn()}
							onCloseWords={fn()}
							onReturnFocus={fn()}
						/>,
						slot,
					)}
			</section>
		</LinkedSessionsFrame>
	);
}

const meta = {
	component: Chat,
	args: { items: [TEXT], links: LINKS, width: 660 },
} satisfies Meta<typeof Chat>;

export default meta;
type Story = StoryObj<typeof meta>;

const pill = (root: HTMLElement) =>
	waitFor(() => {
		const found = root.querySelector<HTMLElement>("[data-fleet-action]");
		if (!found) throw new Error("No pill");
		return found;
	});
const box = (element: Element | null) => {
	if (!element) throw new Error("Nothing there");
	return element.getBoundingClientRect();
};

/** First in the row, and it starts where the message box does. */
export const BesideLinkedSessions: Story = {
	play: async ({ canvasElement }) => {
		const first = await pill(canvasElement);
		await waitFor(() =>
			expect(box(canvasElement.querySelector("nav")).left).toBeGreaterThan(
				box(first).right,
			),
		);
		await expect(box(first).left).toBe(
			box(within(canvasElement).getByTestId("box")).left,
		);
	},
};

/** As wide as the widest chat. One session leaves room for the whole name. */
export const WholeNameBesideOne: Story = {
	args: { items: [LONG], links: LINKS.slice(0, 1), width: 620 },
	play: async ({ canvasElement }) => {
		const name = within(await pill(canvasElement)).getByText(LONG.label);
		await waitFor(() =>
			expect(box(canvasElement.querySelector("nav")).width).toBeGreaterThan(0),
		);
		await expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth);
	},
};

/** The agents keep their room, so a long name is cut at half the row. */
export const BesideAgents: Story = {
	args: {
		items: [LONG],
		links: LINKS.slice(0, 1),
		width: 544,
		agentsWidth: 210,
	},
	play: async ({ canvasElement }) => {
		await pill(canvasElement);
		const canvas = within(canvasElement);
		await expect(box(await canvas.findByTestId("agents")).right).toBeLessThan(
			box(canvas.getByTestId("box")).right,
		);
	},
};

/** With only the changes after it, a long name has the rest of the row. */
export const BesideChanges: Story = {
	args: { items: [LONG], links: [], width: 620, changesWidth: 96 },
	play: async ({ canvasElement }) => {
		const name = within(await pill(canvasElement)).getByText(LONG.label);
		const canvas = within(canvasElement);
		await expect(box(await canvas.findByTestId("changes")).right).toBeLessThan(
			box(canvas.getByTestId("box")).right,
		);
		await expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth);
	},
};

/** The changes and a linked session both keep their room, so a long name is cut. */
export const BesideChangesAndOne: Story = {
	args: {
		items: [LONG],
		links: LINKS.slice(0, 1),
		width: 578,
		changesWidth: 96,
	},
	play: async ({ canvasElement }) => {
		await pill(canvasElement);
		const canvas = within(canvasElement);
		await canvas.findByTestId("changes");
		await waitFor(() =>
			expect(
				canvasElement.querySelector("[data-linked-name]")?.clientWidth,
			).toBeGreaterThan(28),
		);
		await expect(
			box(canvasElement.querySelector("[data-linked-session]")).right,
		).toBeLessThanOrEqual(box(canvas.getByTestId("box")).right);
	},
};

const crowded = async (root: HTMLElement) => {
	await pill(root);
	const canvas = within(root);
	const changes = await canvas.findByTestId("changes");
	const edge = box(canvas.getByTestId("box")).right;
	await waitFor(() => expect(root.querySelector("nav button")).toBeVisible());
	for (const button of root.querySelectorAll("nav button"))
		await expect(box(button).right).toBeLessThanOrEqual(edge);
	return changes;
};

/** As narrow as a pane goes, with every pill: the changes leave the others their room. */
export const EverythingInTheSmallestPane: Story = {
	args: {
		items: [LONG],
		links: LINKS,
		width: 260,
		agentsWidth: 54,
		changesWidth: 36,
	},
	play: async ({ canvasElement }) => {
		await expect(await crowded(canvasElement)).not.toBeVisible();
		await expect(
			canvasElement.querySelector("[data-fleet-mark-menu='none']"),
		).not.toBeVisible();
	},
};

/** A set mark stays there, and the pills before it share what is left. */
export const EverythingAndAMarkInTheSmallestPane: Story = {
	args: {
		...EverythingInTheSmallestPane.args,
		workspaceId: "refunds",
		links: ["icons", "webhooks"].map((to, index) => ({
			from: "refunds",
			to,
			at: index * 60_000,
			kind: "mention",
			text: "",
		})),
	},
	play: async ({ canvas, canvasElement }) => {
		await crowded(canvasElement);
		const mark = canvas.getByRole("button", { name: "Marked urgent" });
		for (const button of canvasElement.querySelectorAll("nav button"))
			await expect(box(button).right).toBeLessThanOrEqual(box(mark).left);
	},
};

export const EverythingInANarrowChat: Story = {
	args: { ...EverythingInTheSmallestPane.args, width: 454 },
	play: async ({ canvasElement }) => {
		await expect(await crowded(canvasElement)).toBeVisible();
	},
};

export const Alone: Story = {
	args: { links: [] },
	play: async ({ canvasElement }) => {
		await expect(await pill(canvasElement)).toHaveTextContent(TEXT.label);
		await expect(canvasElement.querySelector("nav")).toBeNull();
	},
};

/** The mark's button ends where the message box does, with or without anything before it. */
export const OnlyTheMark: Story = {
	args: { items: [], links: [] },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const mark = await canvas.findByRole("button", { name: "Mark session" });
		await expect(box(mark).right).toBe(box(canvas.getByTestId("box")).right);
		await expect(box(mark).bottom).toBeLessThan(
			box(canvas.getByTestId("box")).top,
		);
	},
};

/** The list is over the row, and the pill stays put. */
export const Several: Story = {
	args: { items: THREE },
	play: async ({ canvasElement }) => {
		const first = await pill(canvasElement);
		const before = box(first);
		await userEvent.click(first);
		await expect(
			canvasElement.querySelectorAll("[data-fleet-action-line]"),
		).toHaveLength(3);
		const list = box(canvasElement.querySelector("ul"));
		await expect(list.left).toBe(before.left);
		await expect(list.bottom).toBeLessThanOrEqual(before.top);
		await expect(box(first)).toEqual(before);
	},
};

/** Both names give way, and nothing leaves the row. */
export const NarrowChat: Story = {
	args: { items: THREE, width: 340 },
	play: async ({ canvasElement }) => {
		const first = await pill(canvasElement);
		await waitFor(() =>
			expect(
				canvasElement.querySelector("[data-linked-session]"),
			).toBeVisible(),
		);
		const edge = box(within(canvasElement).getByTestId("box")).right;
		const nav = canvasElement.querySelector("nav");
		await expect(box(nav).right).toBeLessThanOrEqual(edge);
		await expect(nav?.scrollWidth).toBeLessThanOrEqual(nav?.clientWidth ?? 0);
		await expect(first.scrollWidth).toBeLessThanOrEqual(first.clientWidth);
	},
};

const listIn = (root: HTMLElement) => {
	const list = box(root.querySelector("ul"));
	return {
		isWhole: list.height >= 84,
		isInPane: list.top >= box(root.querySelector("section")).top,
		isClearOfPill:
			list.bottom <= box(root.querySelector("[data-fleet-action]")).top,
	};
};

/** With room for the list, it leaves the pill in view. As the user's draft grows in a short pane, it comes down over the box. */
export const DraftGrowsUnderTheList: Story = {
	args: { items: THREE, height: 190 },
	play: async ({ canvasElement }) => {
		await userEvent.click(await pill(canvasElement));
		await expect(listIn(canvasElement)).toEqual({
			isWhole: true,
			isInPane: true,
			isClearOfPill: true,
		});
		await userEvent.type(
			within(canvasElement).getByTestId("box"),
			"{enter}Two{enter}Three{enter}Four{enter}Five",
		);
		await waitFor(() =>
			expect(listIn(canvasElement)).toEqual({
				isWhole: true,
				isInPane: true,
				isClearOfPill: false,
			}),
		);
	},
};
