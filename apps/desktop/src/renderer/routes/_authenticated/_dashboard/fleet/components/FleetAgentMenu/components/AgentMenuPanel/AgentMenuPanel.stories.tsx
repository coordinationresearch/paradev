import type { Meta, StoryObj } from "@storybook/react-vite";
import { cn } from "@superset/ui/utils";
import { MENU_PANEL_CLASS } from "renderer/routes/_authenticated/components/AgentComposer/constants";
import { expect, fn, userEvent } from "storybook/test";
import { focusNext } from "../../../../utils/arrowKeys";
import { AgentMenuPanel } from "./AgentMenuPanel";

const limits = [
	{ id: "5h", label: "5-hour", usedPercent: 38, resetsAt: null },
	{ id: "7d", label: "Weekly", usedPercent: 81, resetsAt: null },
] as unknown as Parameters<typeof AgentMenuPanel>[0]["limits"];

const meta = {
	component: AgentMenuPanel,
	args: {
		agentId: "claude",
		settings: {
			model: "claude-opus-5-6",
			effort: "high",
			permission: "auto",
			contextUsed: 102_000,
			contextSize: 300_000,
			limits: null,
			isUnread: false,
		},
		isAsking: false,
		isWorking: false,
		changing: null,
		limits,
		isReadingLimits: false,
		limitsNote: null,
		onChange: fn(),
		onCompact: fn(),
	},
	render: (args) => (
		<div className={cn("w-80", MENU_PANEL_CLASS)}>
			<AgentMenuPanel {...args} />
		</div>
	),
} satisfies Meta<typeof AgentMenuPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Claude: Story = {
	play: async ({ args, canvas }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Medium" }));
		await expect(args.onChange).toHaveBeenCalledWith(
			{ kind: "model", name: "Opus", effort: "medium" },
			"opus",
		);
		await userEvent.click(canvas.getByRole("button", { name: "Plan" }));
		await expect(args.onChange).toHaveBeenLastCalledWith({
			kind: "permission",
			id: "plan",
			row: undefined,
		});
	},
};

export const Codex: Story = {
	args: {
		agentId: "codex",
		settings: {
			model: "gpt-6.2-sol",
			effort: "xhigh",
			permission: "full",
			contextUsed: 231_000,
			contextSize: 258_400,
			limits: null,
			isUnread: false,
		},
	},
};

export const Reading: Story = {
	args: { settings: null, limits: [], limitsNote: "Login unverified" },
	play: async ({ canvas }) => {
		await expect(canvas.queryByText("Login unverified")).toBeNull();
	},
};

export const Asking: Story = { args: { isAsking: true } };

export const Changing: Story = {
	args: { changing: { kind: "model", name: "Haiku", effort: "high" } },
};

export const ArrowsWalkTheMenu: Story = {
	play: async ({ canvas, canvasElement }) => {
		const on = (name: string) =>
			expect(canvas.getByRole("button", { name })).toHaveFocus();
		await expect(focusNext(canvasElement, "down")).toBe(true);
		await on("Opus 5.6");
		await expect(focusNext(canvasElement, "left")).toBe(false);
		focusNext(canvasElement, "right");
		await expect(document.activeElement).toHaveTextContent(
			/^(Low|Medium|High|Max|Extra high)/,
		);
		await expect(focusNext(canvasElement, "right")).toBe(false);
		canvas.getByRole("button", { name: "Plan" }).focus();
		focusNext(canvasElement, "right");
		await on("Ask first");
		focusNext(canvasElement, "down");
		await on("Compact");
	},
};
