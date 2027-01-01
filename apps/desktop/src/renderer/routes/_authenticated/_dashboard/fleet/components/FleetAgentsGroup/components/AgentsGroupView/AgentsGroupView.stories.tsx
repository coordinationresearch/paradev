import type { Meta, StoryObj } from "@storybook/react-vite";
import { AgentWorkRow } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/components/AgentWorkRow";
import type { AgentWork } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/utils/collectAgentWork";
import { expect, fn, userEvent, within } from "storybook/test";
import {
	minutesAgo,
	STORY_NOW,
	startedStoryRows,
	storyRow,
	storyWave,
} from "../../../../utils/agentTreeFixture";
import { AgentsGroupView } from "./AgentsGroupView";

const { lead, asking, rows } = storyWave;

const subagent: AgentWork = {
	key: "lead:sub",
	kind: "subagent",
	name: "Check the merge conflicts",
	step: "Reading importer.ts",
	startedAtMs: minutesAgo(3),
	terminalId: "lead",
	taskId: "sub",
	canStop: true,
	canBackground: true,
	nested: 2,
};
const subagentRow = storyRow(subagent.name, 1, 3, {
	key: `mac64:${subagent.key}`,
	kind: "subagent",
	engine: undefined,
	current: true,
});
const stop = fn();
const withSubagent = [lead, subagentRow, ...rows.slice(1)];
const bigWave = [
	lead,
	...Array.from({ length: 14 }, (_, index) =>
		storyRow(`Slice ${index + 1}`, 1, 40 - index, {
			engine: index % 2 ? "codex" : "claude",
			status: index === 12 ? "waiting" : "working",
		}),
	),
];

const meta = {
	component: AgentsGroupView,
	decorators: [
		(Story) => (
			<div className="w-72 bg-popover p-1 text-popover-foreground">
				<Story />
			</div>
		),
	],
	args: {
		tree: {
			rows,
			startedRows: startedStoryRows(rows),
			waiting: 1,
			working: 3,
			started: 3,
			hidden: 0,
		},
		hostId: "mac64",
		now: STORY_NOW,
		subagents: [],
		renderSubagent: (work, inTree) => (
			<AgentWorkRow
				key={work.key}
				work={work}
				source={inTree ? undefined : "Claude"}
				now={STORY_NOW}
				onOpen={fn()}
				onStop={stop}
				onMoveToBackground={fn()}
			/>
		),
		onOpen: fn(),
		onShowAll: fn(),
	},
} satisfies Meta<typeof AgentsGroupView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Wave: Story = {
	play: async ({ args, canvasElement }) => {
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: /Needs you/ }),
		);
		await expect(args.onOpen).toHaveBeenCalledWith({ ...asking, depth: 0 });
	},
};

export const WithSubagentHere: Story = {
	args: {
		tree: {
			rows: withSubagent,
			startedRows: startedStoryRows(withSubagent),
			waiting: 1,
			working: 4,
			started: 3,
			hidden: 0,
		},
		subagents: [subagent],
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getAllByText(subagent.name)).toHaveLength(1);
		const button = canvas.getByRole("button", {
			name: `Stop ${subagent.name}`,
			hidden: true,
		});
		button.click();
		await expect(stop).toHaveBeenCalledWith(subagent);
	},
};

export const SubagentBeforeTheTreeLoads: Story = {
	args: {
		tree: {
			rows: [],
			startedRows: [],
			waiting: 0,
			working: 0,
			started: 0,
			hidden: 0,
		},
		subagents: [subagent],
	},
};

export const BigWave: Story = {
	args: {
		tree: {
			rows: bigWave,
			startedRows: startedStoryRows(bigWave),
			waiting: 1,
			working: 14,
			started: 14,
			hidden: 0,
		},
	},
	play: async ({ args, canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByText("Slice 13")).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "Show 8 more" }));
		await expect(args.onShowAll).toHaveBeenCalled();
	},
};

export const LeadAlone: Story = {
	args: {
		tree: {
			rows: [lead],
			startedRows: [],
			waiting: 0,
			working: 1,
			started: 0,
			hidden: 0,
		},
	},
	play: async ({ canvasElement }) => {
		await expect(within(canvasElement).queryByRole("button")).toBeNull();
	},
};
