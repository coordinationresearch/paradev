import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, userEvent, within } from "storybook/test";
import { useCommandHeldStore } from "../../../../utils/commandHeld";
import type { QueueItem } from "../../../../utils/queue";
import { CHAT_VIEW, type TileView } from "../../../../utils/tileViews";
import { TilePinButton } from "../TilePinButton";
import { TileViewSwitch } from "../TileViewSwitch";
import { TileBar } from "./TileBar";

const ITEM: QueueItem = {
	id: "refunds",
	hostId: "studio",
	reachable: true,
	stage: "review",
	priority: "urgent",
	title: "🧮 Tax rounding on refunds",
	tag: "⏳ 3h",
	level: 0,
	score: 2,
	since: null,
};
const page = (key: string, title: string): TileView => ({
	kind: "page",
	key,
	title,
	source: { kind: "private", page: key },
});
const VIEWS: TileView[] = [
	CHAT_VIEW,
	page("verify", "Verify: tax rounding"),
	page("plan", "Refund plan"),
	{
		kind: "site",
		key: "site:docs",
		title: "Rounding rules",
		paneId: "docs",
		url: "https://example.com/rounding",
	},
];

function Bar({
	name,
	views,
	isPinned,
	canPin,
	onOpen,
	onTogglePin,
}: {
	name: string;
	views: TileView[];
	isPinned: boolean;
	canPin: boolean;
	onOpen: () => void;
	onTogglePin: () => void;
}) {
	const [key, setKey] = useState("verify");
	const view = views.find((other) => other.key === key) ?? CHAT_VIEW;
	return (
		<div className="@container/fleet-bar flex h-[34px] w-[640px] bg-background">
			<TileBar
				item={ITEM}
				name={name}
				projectName="Billing service"
				onOpen={onOpen}
			>
				<TileViewSwitch views={views} view={view} onShow={setKey} />
				<TilePinButton
					isPinned={isPinned}
					canPin={canPin}
					onToggle={onTogglePin}
				/>
			</TileBar>
		</div>
	);
}

const meta = {
	title: "Desktop/Fleet/TileBar",
	component: Bar,
	parameters: { layout: "centered" },
	beforeEach: () => useCommandHeldStore.setState({ isHeld: false }),
	args: {
		name: "🚨 👀 🧮 Tax rounding on refunds ⏳ 3h",
		views: VIEWS,
		isPinned: false,
		canPin: true,
		onOpen: fn(),
		onTogglePin: fn(),
	},
} satisfies Meta<typeof Bar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OnAPage: Story = {
	play: async ({ canvasElement, args }) => {
		const canvas = within(canvasElement);
		await userEvent.click(canvas.getByRole("button", { name: "Page 1/2" }));
		await expect(
			canvas.getByRole("button", { name: "Page 2/2" }),
		).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "Chat" }));
		await expect(canvas.getByRole("button", { name: "Chat" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
		await expect(args.onOpen).not.toHaveBeenCalled();
	},
};

export const OnlyAChat: Story = { args: { views: [CHAT_VIEW] } };

export const HoldingCommand: Story = {
	beforeEach: () => useCommandHeldStore.setState({ isHeld: true }),
};

export const Pinned: Story = { args: { isPinned: true } };

export const NoPinLeft: Story = {
	args: { canPin: false },
	play: async ({ canvasElement, args }) => {
		const pin = within(canvasElement).getByRole("button", {
			name: /Three are pinned/,
		});
		await userEvent.click(pin);
		await expect(args.onTogglePin).not.toHaveBeenCalled();
	},
};

export const LongName: Story = {
	args: {
		name: "👀 🧾 Reconcile the October invoices with the bank export ⏳ 3h",
	},
};
