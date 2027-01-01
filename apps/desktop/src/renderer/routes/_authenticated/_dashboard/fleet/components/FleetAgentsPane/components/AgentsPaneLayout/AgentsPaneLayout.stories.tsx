import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@superset/ui/button";
import { fn } from "storybook/test";
import { STORY_NOW, storyWave } from "../../../../utils/agentTreeFixture";
import { AgentHeader } from "../AgentHeader";
import { AgentNote } from "../AgentNote";
import { AgentsPaneLayout } from "./AgentsPaneLayout";

const { asking, rows } = storyWave;
const importer = rows[1] ?? asking;

const meta = {
	component: AgentsPaneLayout,
	decorators: [
		(Story) => (
			<div className="flex h-[480px] w-[420px] bg-background text-foreground">
				<Story />
			</div>
		),
	],
	args: {
		tree: {
			rows,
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
} satisfies Meta<typeof AgentsPaneLayout>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NothingPicked: Story = {};

export const Empty: Story = {
	args: {
		tree: {
			rows: [],
			startedRows: [],
			waiting: 0,
			working: 0,
			started: 0,
			hidden: 0,
		},
	},
};

export const TerminalAgent: Story = {
	args: {
		selectedKey: asking.key,
		children: (
			<>
				<AgentHeader row={asking} now={STORY_NOW} onGoTo={fn()} />
				<pre className="min-h-0 flex-1 p-3 font-mono text-xs">
					{"I can keep the old toggle or drop it.\n\n› Keep it\n  Drop it"}
				</pre>
			</>
		),
	},
};

export const ChatAgent: Story = {
	args: {
		selectedKey: importer.key,
		children: (
			<>
				<AgentHeader row={importer} now={STORY_NOW} onGoTo={fn()} />
				<AgentNote
					action={
						<Button size="sm" variant="outline">
							Go to its chat
						</Button>
					}
				>
					This agent runs in a chat. Read and reply to it there.
				</AgentNote>
			</>
		),
	},
};
