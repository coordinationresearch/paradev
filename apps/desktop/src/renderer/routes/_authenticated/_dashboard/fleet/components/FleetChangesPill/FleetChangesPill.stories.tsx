import type { Meta, StoryObj } from "@storybook/react-vite";
import { cn } from "@superset/ui/utils";
import { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import type { FleetLink } from "shared/types/fleet-links";
import { expect, userEvent, waitFor, within } from "storybook/test";
import type { AgentTree } from "../../utils/agentTree";
import { FleetAgentsPill } from "../FleetAgentsPill";
import {
	FLEET_CHAT_MARK_CLASSNAME,
	FLEET_CHAT_WIDTH_CLASSNAME,
} from "../FleetChatBox";
import { FleetChatPills } from "../FleetChatPills";
import { useChatPills } from "../FleetChatView/hooks/useChatPills";
import { LinkedSessionsFrame } from "../FleetLinkedSessions/storybook/LinkedSessionsFrame";
import { FleetChangesPill } from "./FleetChangesPill";

const HERE = "pages";
const MINUTE = 60_000;
const NO_TREE: AgentTree = {
	rows: [],
	startedRows: [],
	waiting: 0,
	working: 0,
	started: 0,
	hidden: 0,
};
const LINKS: FleetLink[] = ["long", "webhooks", "icons", "refunds"].map(
	(to, index) => ({
		from: HERE,
		to,
		at: index * MINUTE,
		kind: "mention",
		text: "",
	}),
);

function Chat({ hasItem }: { hasItem: boolean }) {
	const [item, setItem] = useState<HTMLElement | null>(null);
	const box = useRef<HTMLInputElement>(null);
	const focusBox = useCallback(() => box.current?.focus(), []);
	const pillRefs = useChatPills(HERE, true, focusBox);
	return (
		<section
			aria-label="Chat"
			className="flex min-w-0 flex-1 flex-col justify-end gap-2 bg-background px-3 pb-3"
		>
			<FleetChatPills
				itemRef={setItem}
				{...pillRefs}
				workspaceId={HERE}
				isActive
			/>
			{item &&
				hasItem &&
				createPortal(
					<button
						type="button"
						className="block h-7 max-w-full truncate rounded-full px-3 text-xs"
					>
						Read the text to Maya and press Send, or change it
					</button>,
					item,
				)}
			<div className={cn("flex w-full gap-2", FLEET_CHAT_WIDTH_CLASSNAME)}>
				<div className={FLEET_CHAT_MARK_CLASSNAME} />
				<input
					ref={box}
					aria-label="Message"
					className="h-9 min-w-0 flex-1 rounded-chat border px-3 text-sm"
				/>
			</div>
		</section>
	);
}

function Session({
	additions = 2,
	deletions = 2,
	running = 0,
	links = [],
	width = 660,
	hasItem = false,
}: {
	additions?: number;
	deletions?: number;
	running?: number;
	links?: FleetLink[];
	width?: number;
	hasItem?: boolean;
}) {
	const [isOpen, setIsOpen] = useState(false);
	const [isTerminal, setIsTerminal] = useState(false);
	const [isListOpen, setIsListOpen] = useState(false);
	const [startedAt] = useState(() => Date.now() - 13 * MINUTE);
	const onToggle = () => setIsOpen(!isOpen);
	return (
		<LinkedSessionsFrame links={links}>
			<div className="flex h-64 flex-col" style={{ width }}>
				<header className="flex h-9 shrink-0 items-center justify-end gap-2 px-2">
					<button type="button" onClick={() => setIsTerminal(!isTerminal)}>
						{isTerminal ? "Chat" : "Terminal"}
					</button>
					<FleetAgentsPill
						workspaceId={HERE}
						tree={NO_TREE}
						subagents={Array.from({ length: running }, () => ({
							startedAtMs: startedAt,
						}))}
						hasFinished={false}
						isOpen={isListOpen}
						onOpenChange={setIsListOpen}
					>
						Agents
					</FleetAgentsPill>
					<FleetChangesPill
						workspaceId={HERE}
						stats={{ fileCount: 1, additions, deletions }}
						isOpen={isOpen}
						onToggle={onToggle}
					>
						<button type="button" aria-pressed={isOpen} onClick={onToggle}>
							Changes
						</button>
					</FleetChangesPill>
				</header>
				<div className="flex min-h-0 flex-1">
					{!isTerminal && <Chat hasItem={hasItem} />}
				</div>
			</div>
		</LinkedSessionsFrame>
	);
}

const meta = {
	component: Session,
	beforeEach: () => prepareSidebarStory(),
} satisfies Meta<typeof Session>;

export default meta;
type Story = StoryObj<typeof meta>;

const pillIn = (root: HTMLElement, role: "banner" | "region") =>
	within(within(root).getByRole(role)).queryByRole("button", {
		name: "Changes",
	});
const inChat = (root: HTMLElement) =>
	waitFor(() => {
		const pill = pillIn(root, "region");
		if (!pill) throw new Error("No pill in the chat");
		return pill;
	});

/** Over the message box and out of the top bar. It starts where the box does, and a press leaves the keyboard in the box. */
export const InTheChat: Story = {
	play: async ({ canvasElement }) => {
		const pill = await inChat(canvasElement);
		const box = within(canvasElement).getByLabelText("Message");
		await expect(pillIn(canvasElement, "banner")).toBeNull();
		await expect(pill.getBoundingClientRect().left).toBe(
			box.getBoundingClientRect().left,
		);
		await userEvent.click(box);
		await userEvent.click(pill);
		await expect(pill).toHaveAttribute("aria-pressed", "true");
		await expect(box).toHaveFocus();
	},
};

export const InTheTerminal: Story = {
	play: async ({ canvasElement }) => {
		await inChat(canvasElement);
		await userEvent.click(within(canvasElement).getByText("Terminal"));
		await waitFor(() => expect(pillIn(canvasElement, "banner")).toBeVisible());
		await userEvent.click(within(canvasElement).getByText("Chat"));
		await expect(await inChat(canvasElement)).toBeVisible();
		await expect(pillIn(canvasElement, "banner")).toBeNull();
	},
};

const fits = async (root: HTMLElement) => {
	const pill = await inChat(root);
	const agents = root.querySelector("[data-chat-agents]");
	await waitFor(() => expect(root.querySelector("nav button")).toBeVisible());
	await expect(agents?.getBoundingClientRect().right).toBeLessThan(
		pill.getBoundingClientRect().left,
	);
	const edge = within(root)
		.getByLabelText("Message")
		.getBoundingClientRect().right;
	for (const button of root.querySelectorAll("section button"))
		await expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(
			edge,
		);
	for (const name of root.querySelectorAll("[data-linked-name]"))
		await expect(name.clientWidth).toBeGreaterThan(28);
	return pill;
};

export const BesideEverything: Story = {
	args: { running: 4, links: LINKS, additions: 1284, deletions: 967 },
	play: async ({ canvasElement }) => {
		await fits(canvasElement);
	},
};

export const NarrowChat: Story = {
	args: { ...BesideEverything.args, width: 340 },
	play: async ({ canvasElement }) => {
		const pill = await fits(canvasElement);
		await expect(pill.querySelector("span")).not.toBeVisible();
		await expect(
			canvasElement.querySelector("[data-linked-session]"),
		).toBeVisible();
	},
};

const staysInRow = async (root: HTMLElement) => {
	const pill = await inChat(root);
	const edge = within(root)
		.getByLabelText("Message")
		.getBoundingClientRect().right;
	for (const button of root.querySelectorAll("section button"))
		await expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(
			edge,
		);
	await expect(pill).toBeVisible();
};

/** A long item leaves the agents and the mark their room. */
export const ItemAndAgentsInTheSmallestPane: Story = {
	args: { ...BesideEverything.args, width: 260, links: [], hasItem: true },
	play: ({ canvasElement }) => staysInRow(canvasElement),
};

export const ItemInTheSmallestPane: Story = {
	args: { ...ItemAndAgentsInTheSmallestPane.args, running: 0 },
	play: ({ canvasElement }) => staysInRow(canvasElement),
};

export const ItemAndAgentsInANarrowChat: Story = {
	args: { ...ItemAndAgentsInTheSmallestPane.args, width: 400 },
	play: ({ canvasElement }) => staysInRow(canvasElement),
};

/** With only the agents beside them the numbers show at any width. */
export const NarrowWithNoLinks: Story = {
	args: { ...BesideEverything.args, width: 260, links: [] },
	play: async ({ canvasElement }) => {
		const pill = await inChat(canvasElement);
		await expect(pill.querySelector("span")).toBeVisible();
		await expect(pill.getBoundingClientRect().right).toBeLessThanOrEqual(
			within(canvasElement).getByLabelText("Message").getBoundingClientRect()
				.right,
		);
	},
};

/** As narrow as a pane goes, where the linked sessions are all behind their number. */
export const SmallestPane: Story = {
	args: { ...BesideEverything.args, width: 260 },
	play: async ({ canvasElement }) => {
		const pill = await fits(canvasElement);
		await expect(pill.clientWidth).toBeLessThan(40);
		await expect(within(canvasElement).getByText("+4")).toBeVisible();
	},
};
