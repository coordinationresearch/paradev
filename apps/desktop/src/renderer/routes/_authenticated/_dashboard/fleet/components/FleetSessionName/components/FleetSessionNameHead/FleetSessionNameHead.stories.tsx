import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { SESSION_HEAD_HEIGHT } from "../../../../utils/sessionHead";
import type { SessionProject } from "../../types";
import { FleetSessionNameField } from "../FleetSessionNameField";

const billing = { name: "Billing service", iconUrl: null, color: "#3b82f6" };
const LONG = "🧮 Refund rounding for every invoice we have sent since March";

function InAChat({
	name,
	project,
	width = 600,
	behind,
	onRename,
}: {
	name: string;
	project: SessionProject | null;
	width?: number;
	/** The chat's words under the head. */
	behind?: string;
	onRename: (next: string) => boolean;
}) {
	const [slot, setSlot] = useState<HTMLElement | null>(null);
	const [isNarrow, setIsNarrow] = useState(false);
	return (
		<div
			className="relative bg-background pb-4"
			style={{ width }}
			data-shot="head"
		>
			{behind && (
				<p className="absolute inset-0 overflow-hidden text-foreground/50 text-sm">
					{behind}
				</p>
			)}
			<FleetSessionNameField
				workspace={{ id: "story", hostId: "studio", name }}
				project={project}
				headSlot={isNarrow ? null : slot}
				onRename={onRename}
			/>
			<div ref={setSlot} data-testid="chat" className="relative" />
			<button
				type="button"
				className="sr-only"
				onPointerEnter={() => setIsNarrow(true)}
			>
				Narrow the chat
			</button>
		</div>
	);
}

const meta = {
	component: InAChat,
	args: {
		name: "🧮 Tax rounding ⏳ 3h",
		project: billing,
		onRename: fn(() => true),
	},
} satisfies Meta<typeof InAChat>;

export default meta;
type Story = StoryObj<typeof meta>;

export const EmojiAndProject: Story = {
	play: async ({ canvasElement }) => {
		const name = within(canvasElement).getByRole("button", {
			name: "Rename session",
		});
		await expect(name).toHaveTextContent(/^Tax rounding$/);
		const head = canvasElement.querySelector("[data-fleet-session-name]");
		await expect(head?.getBoundingClientRect().height).toBe(
			SESSION_HEAD_HEIGHT,
		);
	},
};

export const UrgentWithAStage: Story = {
	args: { name: "🚨 ✋ 🧮 Tax rounding ⏳ 3h" },
	play: async ({ canvasElement }) => {
		await expect(
			within(canvasElement).getByRole("button", { name: "Rename session" }),
		).toHaveTextContent(/^🚨 ✋ Tax rounding$/);
	},
};

export const NoEmoji: Story = { args: { name: "Tax rounding" } };

export const NoProject: Story = { args: { project: null } };

export const NeitherOne: Story = {
	args: { name: "local", project: null },
};

/** The words fade under the circle, which has no live blur to flash. */
export const OverTheChat: Story = {
	args: {
		behind:
			"The push to origin failed, so nothing was exposed and the repository is as it was. ".repeat(
				8,
			),
	},
	play: async ({ canvasElement }) => {
		const face = within(canvasElement).getByTitle(billing.name);
		await expect(getComputedStyle(face).backdropFilter).toBe("none");
	},
};

export const LongNameInANarrowChat: Story = {
	args: { name: LONG, width: 360 },
	play: async ({ canvasElement }) => {
		const pill = within(canvasElement).getByRole("button", {
			name: "Rename session",
		});
		await expect(pill.getBoundingClientRect().width).toBeLessThanOrEqual(328);
	},
};

export const Renaming: Story = {
	play: async ({ args, canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(
			canvas.getByRole("button", { name: "Rename session" }),
		);
		const box = canvas.getByRole("textbox", { name: "Session name" });
		await waitFor(() => expect(box).toHaveFocus());
		await expect(box).toHaveValue("🧮 Tax rounding");
		await userEvent.clear(box);
		await userEvent.type(box, "🚀 Launch");
		await expect(canvas.getByText("🚀")).toBeVisible();
		await userEvent.keyboard("{Enter}");
		await expect(args.onRename).toHaveBeenCalledWith("🚀 Launch ⏳ 3h");
	},
};

/** A chat that gets too narrow for the head moves its name to the title bar. */
export const NarrowedWhileRenaming: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(
			canvas.getByRole("button", { name: "Rename session" }),
		);
		await userEvent.keyboard("🚀 Lau");
		await userEvent.hover(canvas.getByText("Narrow the chat"));
		const box = canvas.getByRole("textbox", { name: "Session name" });
		await expect(canvas.getByTestId("chat")).toBeEmptyDOMElement();
		await expect(box).toHaveFocus();
		await userEvent.keyboard("nch");
		await expect(box).toHaveValue("🚀 Launch");
	},
};
