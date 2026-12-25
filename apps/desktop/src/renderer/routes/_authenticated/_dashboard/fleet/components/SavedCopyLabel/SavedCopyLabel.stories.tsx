import type { Meta, StoryObj } from "@storybook/react-vite";
import { SavedCopyLabel } from "./SavedCopyLabel";

const now = new Date("2026-12-23T12:00:00Z");
const ago = (minutes: number) => now.getTime() - minutes * 60_000;

const meta = {
	component: SavedCopyLabel,
	decorators: [
		(Story) => (
			<div className="relative h-40 w-[640px] bg-background p-3 font-mono text-foreground text-xs">
				<div>● All 214 tests pass. Should I land it?</div>
				<div className="absolute top-1.5 right-3 max-w-[calc(100%-1.5rem)]">
					<Story />
				</div>
			</div>
		),
	],
	args: {
		savedAt: ago(3),
		state: "waiting",
		hostName: "Studio32",
		now,
	},
} satisfies Meta<typeof SavedCopyLabel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Waiting: Story = {};

export const KeysWait: Story = { args: { typed: "yes⏎" } };

export const KeysPastTheLimit: Story = {
	args: { typed: "…and then run the whole suite", typedCut: true },
};

export const CatchingUp: Story = { args: { state: "catching-up" } };

export const Ended: Story = { args: { state: "ended", savedAt: ago(60 * 26) } };

export const JustSaved: Story = { args: { savedAt: ago(0.2) } };

export const UnknownMac: Story = { args: { hostName: null } };

export const NarrowPaneLongName: Story = {
	args: {
		hostName: "Chappy’s MacBook Pro in the living room",
		typed: "run the whole test suite again, then land it⏎",
	},
	decorators: [
		(Story) => (
			<div className="w-60">
				<Story />
			</div>
		),
	],
};
