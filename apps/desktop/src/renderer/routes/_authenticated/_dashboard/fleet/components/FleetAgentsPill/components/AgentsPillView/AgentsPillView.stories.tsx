import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { AgentWorkRow } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/components/AgentWorkRow";
import type { AgentWork } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/utils/collectAgentWork";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { minutesAgo, STORY_NOW } from "../../../../utils/agentTreeFixture";
import { AgentsGroupView } from "../../../FleetAgentsGroup/components/AgentsGroupView";
import { AgentsPillView } from "./AgentsPillView";

const subagents = [
	"Check the merge conflicts",
	"Read the importer's history",
	"Review the settings page",
].map(
	(name, index): AgentWork => ({
		key: `lead:${index}`,
		kind: "subagent",
		name,
		startedAtMs: minutesAgo(3 - index),
		terminalId: "lead",
		taskId: String(index),
		canStop: false,
		canBackground: false,
		nested: 0,
	}),
);

const meta = {
	component: AgentsPillView,
	args: {
		count: 3,
		isOpen: false,
		onOpenChange: fn(),
		children: (
			<AgentsGroupView
				tree={{
					rows: [],
					startedRows: [],
					waiting: 0,
					working: 0,
					started: 0,
					hidden: 0,
				}}
				hostId="mac64"
				now={STORY_NOW}
				subagents={subagents}
				renderSubagent={(work) => (
					<AgentWorkRow
						key={work.key}
						work={work}
						now={STORY_NOW}
						onOpen={fn()}
						onStop={fn()}
						onMoveToBackground={fn()}
					/>
				)}
				onOpen={fn()}
				onShowAll={fn()}
			/>
		),
	},
	render: (args) => {
		const [isOpen, setIsOpen] = useState(args.isOpen);
		return (
			<div className="flex h-72 w-96 items-start justify-end p-2">
				<AgentsPillView {...args} isOpen={isOpen} onOpenChange={setIsOpen} />
			</div>
		);
	},
} satisfies Meta<typeof AgentsPillView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};

export const Opened: Story = {
	play: async ({ canvasElement }) => {
		const pill = within(canvasElement).getByRole("button", {
			name: "Agents 3",
		});
		await userEvent.click(pill);
		await waitFor(() =>
			expect(screen.getByText("Review the settings page")).toBeVisible(),
		);
		await userEvent.keyboard("{Escape}");
		await waitFor(() =>
			expect(screen.queryByText("Review the settings page")).toBeNull(),
		);
		await userEvent.click(pill);
	},
};
