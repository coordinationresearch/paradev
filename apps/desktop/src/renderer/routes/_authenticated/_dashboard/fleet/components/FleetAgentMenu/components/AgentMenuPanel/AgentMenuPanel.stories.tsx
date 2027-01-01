import type { Meta, StoryObj } from "@storybook/react-vite";
import { MENU_PANEL_CLASS } from "@superset/ui/lib/menu";
import { Popover, PopoverContent, PopoverTrigger } from "@superset/ui/popover";
import { cn } from "@superset/ui/utils";
import { type ComponentProps, useState } from "react";
import {
	expect,
	fireEvent,
	fn,
	screen,
	userEvent,
	waitFor,
} from "storybook/test";
import { focusNext } from "../../../../utils/arrowKeys";
import { useMenuFocus } from "../../hooks/useMenuFocus";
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
		<div data-menu-panel="" className={cn(MENU_PANEL_CLASS, "w-80")}>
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

function MenuReadLate(args: ComponentProps<typeof AgentMenuPanel>) {
	const [isOpen, setIsOpen] = useState(false);
	const [isRead, setIsRead] = useState(false);
	return (
		<>
			<button type="button" onClick={() => setIsRead(true)}>
				Read
			</button>
			<Popover open={isOpen} onOpenChange={setIsOpen}>
				<PopoverTrigger>Open</PopoverTrigger>
				<PopoverContent className="w-80 p-0" {...useMenuFocus(isOpen, isRead)}>
					<AgentMenuPanel {...args} settings={isRead ? args.settings : null} />
				</PopoverContent>
			</Popover>
		</>
	);
}

export const WaitsForTheModelBeforeItPicksARow: Story = {
	render: (args) => <MenuReadLate {...args} />,
	play: async ({ canvas }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Open" }));
		const menu = await screen.findByRole("dialog");
		await waitFor(() => expect(menu).toHaveFocus());
		fireEvent.click(canvas.getByText("Read"));
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Opus 5.6" })).toHaveFocus(),
		);
	},
};

export const PointerCarriesTheKeyboard: Story = {
	render: WaitsForTheModelBeforeItPicksARow.render,
	play: async (context) => {
		await WaitsForTheModelBeforeItPicksARow.play?.(context);
		const menu = screen.getByRole("dialog");
		const haiku = screen.getByRole("button", { name: /^Haiku/ });
		await userEvent.hover(haiku);
		await expect(haiku).toHaveFocus();
		focusNext(menu, "up");
		await expect(haiku).not.toHaveFocus();
		await expect(document.activeElement).toHaveAttribute("aria-pressed");
		await expect(getComputedStyle(haiku).backgroundColor).toBe(
			"rgba(0, 0, 0, 0)",
		);
		await userEvent.unhover(haiku);
		await expect(menu).toHaveFocus();
	},
};
