import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { FleetPageChoices } from "./FleetPageChoices";

const changes = [
	{ key: "layout", json: '"Two columns"' },
	{ key: "ship", json: "true" },
];

const meta = {
	component: FleetPageChoices,
	args: {
		changes,
		isWaiting: true,
		unsent: 0,
		isSending: false,
		outcome: null,
		error: null,
		onSend: fn(),
	},
	decorators: [
		(Story) => (
			<div className="flex h-80 w-[420px] flex-col border">
				<div className="flex-1 bg-card p-6 text-sm">
					Which layout should the sidebar use?
				</div>
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof FleetPageChoices>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SessionWaits: Story = {
	play: async ({ canvasElement, args }) => {
		const send = within(canvasElement).getByRole("button", {
			name: "Send to session",
		});
		await waitFor(() => expect(send).toBeEnabled());
		await userEvent.click(send);
		await expect(args.onSend).toHaveBeenCalledWith(changes);
	},
};

export const NobodyWaits: Story = { args: { isWaiting: false } };

/** A value changed less than half a second ago. */
export const JustChanged: Story = { args: { settleMs: 1_000_000 } };

export const LongAndRemoved: Story = {
	args: {
		changes: [
			{
				key: "notes",
				json: JSON.stringify(
					"Keep the header as it is, but move the search field under it. ".repeat(
						8,
					),
				),
			},
			{ key: "a-name-that-says-everything-about-its-question", json: "3" },
			{ key: "old-answer", json: null },
		],
	},
};

export const ManyValues: Story = {
	args: {
		changes: Array.from({ length: 24 }, (_, i) => ({
			key: `row-${i + 1}`,
			json: i % 3 ? "true" : '"Later"',
		})),
	},
};

export const Sending: Story = { args: { isSending: true } };

export const Sent: Story = { args: { changes: [], outcome: "sent" } };

export const Saved: Story = { args: { changes: [], outcome: "saved" } };

export const WaitsOnThisMac: Story = {
	args: { isWaiting: false, unsent: 2 },
};

export const SendFailed: Story = { args: { error: "send" } };

export const PageIsFull: Story = { args: { error: "quota_exceeded" } };

export const SavesTooOften: Story = { args: { error: "rate_limited" } };

export const PageMoved: Story = { args: { error: "revoked" } };

export const NotSaved: Story = {
	args: { changes: [], error: "unavailable" },
};
