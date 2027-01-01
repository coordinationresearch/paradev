import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { SESSION_HEAD_HEIGHT } from "../../../../utils/sessionHead";
import type { SessionProject } from "../../types";
import { FleetSessionNameField } from "../FleetSessionNameField";

const billing = { name: "Billing service", iconUrl: null, color: "#3b82f6" };
const fleet = {
	name: "Fleet",
	iconUrl:
		"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 18 18'%3E%3Crect width='18' height='18' fill='%23446c3c'/%3E%3C/svg%3E",
	color: null,
};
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

async function expectBadgeInItsCut(canvasElement: HTMLElement) {
	const face = canvasElement.querySelector("[data-session-face]");
	const badge = canvasElement.querySelector("[data-project-badge]");
	if (!face || !badge) throw new Error("The circle or its badge is missing");
	await expect(getComputedStyle(face).clipPath).toContain("evenodd");
	await expect(getComputedStyle(badge).outlineStyle).toBe("none");
	const circle = face.getBoundingClientRect();
	const icon = badge.getBoundingClientRect();
	await expect([
		icon.left - circle.left,
		icon.top - circle.top,
		icon.width,
		icon.height,
	]).toEqual([33, 32, 18, 18]);
}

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
		await expectBadgeInItsCut(canvasElement);
	},
};

/** The icon fills its shape: no edge of its own beside the cut. */
export const EmojiAndProjectIcon: Story = {
	args: { name: "💻 Mac setup", project: fleet },
	play: async ({ canvasElement }) => {
		await expectBadgeInItsCut(canvasElement);
		const icon = within(canvasElement).getByAltText("Fleet icon");
		await expect(icon.getBoundingClientRect().width).toBe(18);
	},
};

export const UrgentWithAStage: Story = {
	args: { name: "🚨 ✋ 🧮 Tax rounding ⏳ 3h" },
	play: async ({ canvasElement }) => {
		await expect(
			within(canvasElement).getByRole("button", { name: "Rename session" }),
		).toHaveTextContent(/^🚨 Tax rounding✋$/);
	},
};

const isWhole: Story["play"] = async ({ canvasElement }) => {
	const face = canvasElement.querySelector("[data-session-face]");
	if (!face) throw new Error("The circle is missing");
	await expect(getComputedStyle(face).clipPath).toBe("none");
};

export const NoEmoji: Story = {
	args: { name: "Tax rounding" },
	play: isWhole,
};

export const NoProject: Story = { args: { project: null }, play: isWhole };

export const NeitherOne: Story = {
	args: { name: "local", project: null },
};

/** The cut is in pixels, so the circle and its badge must be too. */
export const LargerRootText: Story = {
	play: async ({ canvasElement }) => {
		const root = document.documentElement;
		const before = root.style.fontSize;
		root.style.fontSize = "20px";
		try {
			await expectBadgeInItsCut(canvasElement);
		} finally {
			root.style.fontSize = before;
		}
	},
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
		const face = canvasElement.querySelector("[data-session-face]");
		if (!face) throw new Error("The circle is missing");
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
