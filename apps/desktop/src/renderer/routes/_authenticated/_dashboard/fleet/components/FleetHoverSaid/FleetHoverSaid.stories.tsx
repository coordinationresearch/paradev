import type { Meta, StoryObj } from "@storybook/react-vite";
import { FleetHoverBranch } from "../FleetHoverBranch";
import { FleetHoverSaid } from "./FleetHoverSaid";

const now = new Date("2026-12-24T12:00:00Z");
const ago = (minutes: number) => now.getTime() - minutes * 60_000;

const meta = {
	component: FleetHoverSaid,
	decorators: [
		(Story) => (
			<div className="w-80 space-y-3 rounded-md border bg-popover p-4 text-popover-foreground">
				<Story />
				<FleetHoverBranch
					branch="tax-rounding"
					githubUrl="https://github.com/acme/shop/tree/tax-rounding"
					onEdit={() => {}}
				/>
			</div>
		),
	],
	args: {
		now,
		said: {
			kind: "stop",
			at: ago(12),
			line: "Quick: round each line or only the total? Say **line** or `total`.",
			asked: "why is the invoice a cent off from the order page",
		},
	},
} satisfies Meta<typeof FleetHoverSaid>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WaitingOnYou: Story = {};

export const Working: Story = {
	args: {
		said: {
			kind: "submit",
			at: ago(2),
			line: "The rounding tests pass. Next I'm checking the refund path, which uses the old helper.",
			asked: "round each line",
		},
	},
};

export const JustAsked: Story = {
	args: {
		said: { kind: "submit", at: ago(0), line: "", asked: "round each line" },
	},
};

export const Stopped: Story = {
	args: {
		said: { kind: "failed", at: ago(95), line: "", asked: "round each line" },
	},
};

export const LongReply: Story = {
	args: {
		said: {
			kind: "stop",
			at: ago(60 * 26),
			line: `Review: the page is open in your sidebar. ${"It shows the invoice before and after, with the refund and the partial refund beside it. ".repeat(6)}`,
			asked:
				"can you show me every place a customer would see this number, ".repeat(
					4,
				),
		},
	},
};
