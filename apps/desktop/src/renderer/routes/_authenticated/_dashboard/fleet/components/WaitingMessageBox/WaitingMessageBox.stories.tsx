import type { Meta, StoryObj } from "@storybook/react-vite";
import { WaitingMessageBox } from "./WaitingMessageBox";

const text =
	"how does it perform so much better than the other agents? that doesn't seem right";

const meta = {
	component: WaitingMessageBox,
	decorators: [
		(Story) => (
			<div className="flex h-56 w-[640px] flex-col bg-background text-foreground">
				<div className="flex-1 p-3 font-mono text-xs">
					● Memo finds 9 of 10 people; the next best agent finds 4.
				</div>
				<Story />
			</div>
		),
	],
	args: {
		message: null,
		hostName: "Mac64",
		isLive: false,
		isKept: true,
		isOlderMac: false,
		onWrite: () => {},
		onSubmit: () => {},
		onDiscard: () => {},
	},
} satisfies Meta<typeof WaitingMessageBox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const Writing: Story = {
	args: { message: { text, read: 1, status: "writing" } },
};
export const Waiting: Story = {
	args: { message: { text, read: 1, status: "waiting" } },
};
export const MayMissTheReply: Story = {
	args: { message: { text, read: null, status: "waiting" } },
};
export const WaitsForItsUpdate: Story = {
	args: {
		message: { text, read: 1, status: "waiting" },
		isLive: true,
		isOlderMac: true,
	},
};
export const AboutToSend: Story = {
	args: {
		message: { text, read: 1, status: "waiting" },
		isLive: true,
		isOver: true,
	},
};
export const NotKept: Story = {
	args: { message: { text, read: 1, status: "writing" }, isKept: false },
};
export const Sending: Story = {
	args: {
		message: { text, read: 1, status: "sending" },
		isLive: true,
		isOver: true,
	},
};
export const MovedOn: Story = {
	args: {
		message: { text, read: 1, status: "held", why: "moved-on" },
		isLive: true,
	},
};
export const InDoubt: Story = {
	args: {
		message: { text, read: 1, status: "held", why: "in-doubt" },
		isLive: true,
	},
};
