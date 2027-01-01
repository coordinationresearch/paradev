import type { Meta, StoryObj } from "@storybook/react-vite";
import { cn } from "@superset/ui/utils";
import { useCallback, useRef, useState } from "react";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import type { FleetLink } from "shared/types/fleet-links";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { AgentTree } from "../../utils/agentTree";
import {
	FLEET_CHAT_MARK_CLASSNAME,
	FLEET_CHAT_WIDTH_CLASSNAME,
} from "../FleetChatBox";
import { FleetChatPills } from "../FleetChatPills";
import { usePlaceAgents } from "../FleetChatView/hooks/usePlaceAgents";
import { LinkedSessionsFrame } from "../FleetLinkedSessions/storybook/LinkedSessionsFrame";
import { FleetAgentsPill } from "./FleetAgentsPill";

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
const LINKS: FleetLink[] = ["icons", "refunds"].map((to, index) => ({
	from: HERE,
	to,
	at: index * MINUTE,
	kind: "mention",
	text: "",
}));

function Chat({ name, isActive }: { name: string; isActive: boolean }) {
	const box = useRef<HTMLInputElement>(null);
	const focusBox = useCallback(() => box.current?.focus(), []);
	const agentsRef = usePlaceAgents(HERE, isActive, focusBox);
	return (
		<section
			aria-label={name}
			className="flex min-w-0 flex-1 flex-col justify-end gap-2 bg-background px-3 pb-3"
		>
			<FleetChatPills
				itemRef={null}
				agentsRef={agentsRef}
				workspaceId={HERE}
				isActive
			/>
			<div className={cn("flex w-full gap-2", FLEET_CHAT_WIDTH_CLASSNAME)}>
				<div className={FLEET_CHAT_MARK_CLASSNAME} />
				<input
					ref={box}
					aria-label={`Message ${name}`}
					className="h-9 min-w-0 flex-1 rounded-chat border px-3 text-sm"
				/>
			</div>
		</section>
	);
}

function Session({
	running = 4,
	links = LINKS,
	width = 660,
	startsInTerminal = false,
	isSplit = false,
	startsIn = "First",
}: {
	running?: number;
	links?: FleetLink[];
	width?: number;
	startsInTerminal?: boolean;
	isSplit?: boolean;
	startsIn?: string;
}) {
	const [isOpen, setIsOpen] = useState(false);
	const [isTerminal, setIsTerminal] = useState(startsInTerminal);
	const [active, setActive] = useState(startsIn);
	const [startedAt] = useState(() => Date.now() - 13 * MINUTE);
	const names = isSplit ? ["First", "Second"] : ["First"];
	return (
		<LinkedSessionsFrame links={links}>
			<div className="flex h-80 flex-col" style={{ width }}>
				<header className="flex h-9 shrink-0 items-center justify-end gap-2 px-2">
					<button type="button" onClick={() => setIsTerminal(!isTerminal)}>
						{isTerminal ? "Chat" : "Terminal"}
					</button>
					{isSplit && (
						<button type="button" onClick={() => setActive("Second")}>
							Go to second
						</button>
					)}
					<FleetAgentsPill
						workspaceId={HERE}
						tree={NO_TREE}
						subagents={Array.from({ length: running }, (_, index) => ({
							startedAtMs: startedAt + index * MINUTE,
						}))}
						hasFinished={false}
						isOpen={isOpen}
						onOpenChange={setIsOpen}
					>
						<button type="button" className="p-2 text-xs">
							Review the settings page
						</button>
					</FleetAgentsPill>
				</header>
				<div className="flex min-h-0 flex-1">
					{!isTerminal &&
						names.map((name) => (
							<Chat key={name} name={name} isActive={name === active} />
						))}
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

const inBar = (root: HTMLElement) =>
	within(within(root).getByRole("banner")).queryByRole("button", {
		name: /agent/i,
	});
const inChat = (root: HTMLElement, name = "First") =>
	within(within(root).getByRole("region", { name })).queryByRole("button", {
		name: /agents/i,
	});

const left = (element: HTMLElement | null) =>
	element?.getBoundingClientRect().left;

/** Over the message box, first in the row, and out of the top bar. It starts where the box does, not over the agent's circle. */
export const InTheChat: Story = {
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(inChat(canvasElement)).toHaveTextContent("4 agents"),
		);
		expect(inChat(canvasElement)).toHaveTextContent("13m");
		expect(inBar(canvasElement)).toBeNull();
		expect(left(inChat(canvasElement))).toBe(
			left(within(canvasElement).getByLabelText("Message First")),
		);
	},
};

export const NoLinkedSessions: Story = { args: { links: [] } };

/** The list opens over the pill, and the message box has the keyboard after it. */
export const Opened: Story = {
	args: { links: [] },
	play: async ({ canvasElement }) => {
		const pill = await waitFor(() => {
			const found = inChat(canvasElement);
			expect(found).not.toBeNull();
			return found as HTMLElement;
		});
		await userEvent.click(pill);
		const list = await screen.findByRole("dialog", { name: "Agents" });
		await waitFor(() =>
			expect(list.getBoundingClientRect().bottom).toBeLessThanOrEqual(
				pill.getBoundingClientRect().top,
			),
		);
		await userEvent.keyboard("{Escape}");
		await waitFor(() =>
			expect(
				within(canvasElement).getByLabelText("Message First"),
			).toHaveFocus(),
		);
		await userEvent.click(pill);
		await screen.findByRole("dialog", { name: "Agents" });
	},
};

/** A click on the transcript leaves the keyboard where it was. */
export const ClickedAway: Story = {
	args: { links: [] },
	play: async ({ canvasElement }) => {
		const pill = await waitFor(() => {
			const found = inChat(canvasElement);
			expect(found).not.toBeNull();
			return found as HTMLElement;
		});
		await userEvent.click(pill);
		await screen.findByRole("dialog", { name: "Agents" });
		await userEvent.click(within(canvasElement).getByRole("region"));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		// The list gives the keyboard back a task after it closes.
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(
			within(canvasElement).getByLabelText("Message First"),
		).not.toHaveFocus();
	},
};

/** Going to another chat closes the list, which doesn't open again there. */
export const MovedWhileOpen: Story = {
	args: { isSplit: true, width: 900, links: [] },
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(inChat(canvasElement, "First")).toBeVisible());
		await userEvent.click(inChat(canvasElement, "First") as HTMLElement);
		await screen.findByRole("dialog", { name: "Agents" });
		// Changes the chat with nothing pressed or focused outside the list.
		within(canvasElement).getByRole("button", { name: "Go to second" }).click();
		await waitFor(() => expect(inChat(canvasElement, "Second")).toBeVisible());
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		expect(inChat(canvasElement, "Second")).toHaveAttribute(
			"aria-expanded",
			"false",
		);
	},
};

/** Beside the terminal the user is in, the pill keeps the keyboard. */
export const ClosedInAnotherPane: Story = {
	args: { links: [], startsIn: "A terminal" },
	play: async ({ canvasElement }) => {
		const pill = await waitFor(() => {
			const found = inChat(canvasElement);
			expect(found).not.toBeNull();
			return found as HTMLElement;
		});
		await userEvent.click(pill);
		await screen.findByRole("dialog", { name: "Agents" });
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(pill).toHaveFocus());
	},
};

export const InTheTerminal: Story = {
	args: { startsInTerminal: true },
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(inBar(canvasElement)).toBeVisible());
		await userEvent.click(within(canvasElement).getByText("Chat"));
		await waitFor(() => expect(inChat(canvasElement)).toBeVisible());
		expect(inBar(canvasElement)).toBeNull();
		await userEvent.click(within(canvasElement).getByText("Terminal"));
		await waitFor(() => expect(inBar(canvasElement)).toBeVisible());
	},
};

/** One count, in the chat the user is in. */
export const TwoChats: Story = {
	args: { isSplit: true, width: 900, links: [] },
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(inChat(canvasElement, "First")).toBeVisible());
		expect(inChat(canvasElement, "Second")).toBeNull();
		await userEvent.click(within(canvasElement).getByText("Go to second"));
		await waitFor(() => expect(inChat(canvasElement, "Second")).toBeVisible());
		expect(inChat(canvasElement, "First")).toBeNull();
	},
};

const MANY_LINKS: FleetLink[] = ["long", "webhooks", "icons", "refunds"].map(
	(to, index) => ({
		from: HERE,
		to,
		at: index * MINUTE,
		kind: "mention",
		text: "",
	}),
);

/** Checks that each linked session's name can be read and nothing leaves its pill. */
const linkedPills = async (root: HTMLElement, count: number) => {
	await waitFor(() => expect(inChat(root)).toBeVisible());
	const pills = [
		...root.querySelectorAll<HTMLElement>("[data-linked-session]"),
	];
	expect(pills).toHaveLength(count);
	for (const pill of pills) {
		expect(pill.scrollWidth).toBeLessThanOrEqual(pill.clientWidth);
		expect(
			pill.querySelector("[data-linked-name]")?.clientWidth,
		).toBeGreaterThan(28);
	}
	return pills;
};

/** The narrowest chat with room for two linked sessions. */
export const RoomForTwo: Story = {
	args: { width: 490, links: MANY_LINKS },
	play: async ({ canvasElement }) => {
		await linkedPills(canvasElement, 2);
		expect(within(canvasElement).getByText("+2")).toBeVisible();
	},
};

export const NarrowChat: Story = {
	args: { width: 340, links: MANY_LINKS },
	play: async ({ canvasElement }) => {
		const [linked] = await linkedPills(canvasElement, 1);
		expect(linked).toHaveTextContent("40m");
		expect(linked?.querySelector("[data-fleet-tag]")).toBeVisible();
		expect(inChat(canvasElement)?.clientWidth).toBeLessThan(60);
	},
};

/** As narrow as a pane goes. */
export const SmallestPane: Story = {
	args: { width: 260, links: MANY_LINKS },
	play: async ({ canvasElement }) => {
		const [linked] = await linkedPills(canvasElement, 1);
		expect(linked?.querySelector("[data-fleet-tag]")).not.toBeVisible();
		const more = within(canvasElement).getByText("+3");
		expect(more.getBoundingClientRect().right).toBeLessThanOrEqual(
			within(canvasElement)
				.getByLabelText("Message First")
				.getBoundingClientRect().right,
		);
	},
};

export const NoneRunning: Story = {
	args: { running: 0, links: [] },
	play: async ({ canvasElement }) => {
		expect(inBar(canvasElement)).toBeNull();
		expect(inChat(canvasElement)).toBeNull();
		expect(
			canvasElement.querySelector("section")?.children[0],
		).not.toBeVisible();
	},
};
