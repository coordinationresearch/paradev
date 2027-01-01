import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import {
	storyRow as row,
	STORY_NOW,
	storyWave,
} from "../../utils/agentTreeFixture";
import { FleetAgentTree } from "./FleetAgentTree";

const { lead, asking, rows: wave } = storyWave;

const meta = {
	component: FleetAgentTree,
	decorators: [
		(Story) => (
			<div className="w-72 bg-popover p-1 text-popover-foreground">
				<Story />
			</div>
		),
	],
	args: {
		tree: {
			rows: wave,
			startedRows: [],
			waiting: 1,
			working: 3,
			started: 3,
			hidden: 0,
		},
		hostId: "mac64",
		now: STORY_NOW,
		onOpen: fn(),
	},
} satisfies Meta<typeof FleetAgentTree>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Wave: Story = {
	play: async ({ args, canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByRole("button", { name: /docs/ })).toBeDisabled();
		await userEvent.click(canvas.getByRole("button", { name: /Needs you/ }));
		await expect(args.onOpen).toHaveBeenCalledWith(asking);
	},
};

export const Selected: Story = { args: { selectedKey: asking.key } };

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
};

export const MacOffline: Story = {
	args: {
		tree: {
			rows: [
				lead,
				row("Build the importer", 1, 18, {
					engine: "codex",
					hostId: "studio32",
					hostName: "Studio32",
					status: "unknown",
					reachable: false,
					canAnswer: false,
				}),
				row("Run the migration tests", 1, 55, {
					kind: "run",
					engine: "cloud",
					status: "unknown",
					canAnswer: false,
				}),
				row("Build the export button", 1, 25, { status: "failed" }),
				row("Check the copy", 1, 12, { status: "ready" }),
			],
			startedRows: [],
			waiting: 0,
			working: 1,
			started: 1,
			hidden: 0,
		},
	},
};

export const DeepAndCut: Story = {
	args: {
		tree: {
			rows: Array.from({ length: 8 }, (_, depth) =>
				row(
					`Level ${depth + 1}: compare the released schema with the current migration`,
					depth,
					60 - depth * 5,
				),
			),
			startedRows: [],
			waiting: 0,
			working: 8,
			started: 1,
			hidden: 34,
		},
	},
};
