import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ComponentProps, useState } from "react";
import { expect, fn, userEvent, within } from "storybook/test";
import type { QueueItem } from "../../../../utils/queue";
import { CHAT_VIEW, type TileView } from "../../../../utils/tileViews";
import { TilePinButton } from "../TilePinButton";
import { TileSwapButton } from "../TileSwapButton";
import { TileViewSwitch } from "../TileViewSwitch";
import { FleetTileHeader } from "./FleetTileHeader";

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

interface HeaderProps {
	item: QueueItem;
	views: TileView[];
	startsOn: string;
	isPinned: boolean;
	canPin: boolean;
	onOpen: ComponentProps<typeof FleetTileHeader>["onOpen"];
	onTogglePin: () => void;
	onSwap: () => void;
}

function Header({
	item,
	views,
	startsOn,
	isPinned,
	canPin,
	onOpen,
	onTogglePin,
	onSwap,
}: HeaderProps) {
	const [key, setKey] = useState(startsOn);
	const view = views.find((other) => other.key === key) ?? CHAT_VIEW;
	return (
		<div className="group w-[640px] rounded-md border border-border bg-background">
			<FleetTileHeader
				slot={0}
				item={item}
				projectName="Billing service"
				hostName="Studio"
				onOpen={onOpen}
			>
				<TileViewSwitch views={views} view={view} onShow={setKey} />
				<TileSwapButton shortcut="⌘K" onSwap={onSwap} />
				<TilePinButton
					isPinned={isPinned}
					canPin={canPin}
					onToggle={onTogglePin}
				/>
			</FleetTileHeader>
		</div>
	);
}

const meta = {
	title: "Desktop/Fleet/FleetTileHeader",
	component: Header,
	parameters: { layout: "centered" },
	args: {
		item: ITEM,
		views: VIEWS,
		startsOn: "verify",
		isPinned: false,
		canPin: true,
		onOpen: fn(),
		onTogglePin: fn(),
		onSwap: fn(),
	},
} satisfies Meta<typeof Header>;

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

export const OnlyAChat: Story = {
	args: { views: [CHAT_VIEW], startsOn: "chat" },
};

export const Swapping: Story = {
	play: async ({ canvasElement, args }) => {
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "Swap this session" }),
		);
		await expect(args.onSwap).toHaveBeenCalled();
		await expect(args.onOpen).not.toHaveBeenCalled();
	},
};

export const Pinned: Story = { args: { isPinned: true } };

export const NoPinLeft: Story = {
	args: { canPin: false },
	play: async ({ canvasElement, args }) => {
		const pin = within(canvasElement).getByRole("button", {
			name: /Three tiles are pinned/,
		});
		await userEvent.click(pin);
		await expect(args.onTogglePin).not.toHaveBeenCalled();
	},
};

export const LongName: Story = {
	args: {
		item: {
			...ITEM,
			priority: null,
			title: "🧾 Reconcile the October invoices with the bank export",
		},
	},
};
