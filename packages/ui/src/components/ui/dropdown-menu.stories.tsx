import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	ArchiveIcon,
	CopyIcon,
	GitBranchIcon,
	GitPullRequestIcon,
	PencilIcon,
	TerminalIcon,
	Trash2Icon,
} from "lucide-react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { Button } from "./button";
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuShortcut,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from "./dropdown-menu";

const onArchive = fn();

const meta = {
	title: "UI/DropdownMenu",
	component: DropdownMenu,
	decorators: [
		(Story) => (
			<div className="min-h-[420px] bg-background p-8 text-foreground">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof DropdownMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	args: { defaultOpen: true },
	render: (args) => (
		<DropdownMenu {...args}>
			<DropdownMenuTrigger asChild>
				<Button variant="outline">Workspace actions</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" className="w-60">
				<DropdownMenuLabel>fix/terminal-resize</DropdownMenuLabel>
				<DropdownMenuSeparator />
				<DropdownMenuGroup>
					<DropdownMenuItem>
						<TerminalIcon />
						New terminal
						<DropdownMenuShortcut>⌘T</DropdownMenuShortcut>
					</DropdownMenuItem>
					<DropdownMenuItem>
						<GitPullRequestIcon />
						Create pull request
						<DropdownMenuShortcut>⇧⌘P</DropdownMenuShortcut>
					</DropdownMenuItem>
					<DropdownMenuItem>
						<CopyIcon />
						Copy branch name
					</DropdownMenuItem>
					<DropdownMenuItem disabled>
						<GitBranchIcon />
						Rebase on main
					</DropdownMenuItem>
				</DropdownMenuGroup>
				<DropdownMenuSeparator />
				<DropdownMenuItem>
					<PencilIcon />
					Rename
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={onArchive}>
					<ArchiveIcon />
					Archive
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem variant="destructive">
					<Trash2Icon />
					Delete workspace
					<DropdownMenuShortcut>⌘⌫</DropdownMenuShortcut>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	),
};

export const Scrolled: Story = {
	args: { defaultOpen: true },
	render: (args) => (
		<DropdownMenu {...args}>
			<DropdownMenuTrigger asChild>
				<Button variant="outline">Base branch</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" className="max-h-40 w-60">
				{["main", "develop", "release/2.4", "fix/terminal-resize"].map(
					(branch) => (
						<DropdownMenuItem key={branch}>{branch}</DropdownMenuItem>
					),
				)}
				<DropdownMenuSeparator />
				<DropdownMenuItem>Browse all branches</DropdownMenuItem>
				<DropdownMenuItem>Fetch from origin</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	),
	play: async () => {
		const menu = await within(document.body).findByRole("menu");
		await waitFor(() => {
			menu.scrollTop = menu.scrollHeight;
			expect(menu.scrollTop).toBeGreaterThan(0);
			const pointer = menu.querySelector("[data-menu-pointer]");
			const box = pointer?.getBoundingClientRect();
			if (!box) throw new Error("The menu has no pointer");
			expect(box.bottom).toBeLessThanOrEqual(
				menu.getBoundingClientRect().top + 1,
			);
			expect(
				pointer?.contains(
					document.elementFromPoint(
						box.left + box.width / 2,
						box.top + box.height / 2,
					),
				),
			).toBe(true);
		});
	},
};

/** A header's small ⋯ over a menu as wide as its words, which is rarely a whole number of pixels. */
export const PointsAtASmallButton: Story = {
	args: { defaultOpen: true },
	render: (args) => (
		<div className="fixed top-2 right-60">
			<DropdownMenu {...args}>
				<DropdownMenuTrigger aria-label="More actions" className="size-7">
					…
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">
					<DropdownMenuItem style={{ width: 180.34375 }}>
						Split Right
					</DropdownMenuItem>
					<DropdownMenuItem>Hide Panel</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
	),
	play: async ({ canvasElement }) => {
		const menu = await within(document.body).findByRole("menu");
		const pointer = menu.querySelector("[data-menu-pointer]");
		const button = canvasElement.querySelector('[aria-label="More actions"]');
		if (!pointer || !button) throw new Error("No pointer or button");
		await waitFor(() => {
			expect(getComputedStyle(pointer).visibility).toBe("visible");
			const point = pointer.getBoundingClientRect();
			const target = button.getBoundingClientRect();
			expect(point.left).toBeGreaterThanOrEqual(target.left);
			expect(point.right).toBeLessThanOrEqual(target.right);
		});
	},
};

export const EndWhileOpening: Story = {
	render: Scrolled.render,
	play: async ({ canvasElement }) => {
		const body = within(document.body);
		within(canvasElement).getByRole("button", { name: "Base branch" }).focus();
		await userEvent.keyboard("{Enter}");
		const menu = await body.findByRole("menu");
		const opening = menu.getAnimations();
		expect(opening.length).toBeGreaterThan(0);
		for (const animation of opening) animation.pause();
		await waitFor(() =>
			expect(body.getByRole("menuitem", { name: "main" })).toHaveFocus(),
		);
		await userEvent.keyboard("{End}");
		const last = body.getByRole("menuitem", { name: "Fetch from origin" });
		await waitFor(() => expect(last).toHaveFocus());
		for (const animation of opening) animation.finish();
		await waitFor(() =>
			expect(last.getBoundingClientRect().bottom).toBeLessThanOrEqual(
				menu.getBoundingClientRect().bottom,
			),
		);
	},
};

export const CheckboxItems: Story = {
	args: { defaultOpen: true },
	render: (args) => (
		<DropdownMenu {...args}>
			<DropdownMenuTrigger asChild>
				<Button variant="outline">View</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" className="w-56">
				<DropdownMenuLabel inset>Panels</DropdownMenuLabel>
				<DropdownMenuCheckboxItem checked>Changes</DropdownMenuCheckboxItem>
				<DropdownMenuCheckboxItem checked={false}>
					Terminal
				</DropdownMenuCheckboxItem>
				<DropdownMenuCheckboxItem checked disabled>
					Chat
				</DropdownMenuCheckboxItem>
				<DropdownMenuSeparator />
				<DropdownMenuLabel>Sidebar</DropdownMenuLabel>
				<DropdownMenuCheckboxItem checked indicator="end">
					Show archived workspaces
				</DropdownMenuCheckboxItem>
				<DropdownMenuCheckboxItem checked={false} indicator="end">
					Group by project
				</DropdownMenuCheckboxItem>
			</DropdownMenuContent>
		</DropdownMenu>
	),
};

export const RadioItems: Story = {
	args: { defaultOpen: true },
	render: (args) => (
		<DropdownMenu {...args}>
			<DropdownMenuTrigger asChild>
				<Button variant="outline">Sort tasks</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" className="w-56">
				<DropdownMenuLabel inset>Sort by</DropdownMenuLabel>
				<DropdownMenuRadioGroup value="updated">
					<DropdownMenuRadioItem value="updated">
						Last updated
					</DropdownMenuRadioItem>
					<DropdownMenuRadioItem value="created">Created</DropdownMenuRadioItem>
					<DropdownMenuRadioItem value="priority">
						Priority
					</DropdownMenuRadioItem>
					<DropdownMenuRadioItem value="assignee" disabled>
						Assignee
					</DropdownMenuRadioItem>
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	),
};

export const Submenu: Story = {
	args: { defaultOpen: true },
	render: (args) => (
		<DropdownMenu {...args}>
			<DropdownMenuTrigger asChild>
				<Button variant="outline">Task actions</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" className="w-56">
				<DropdownMenuItem inset>Open task</DropdownMenuItem>
				<DropdownMenuSub>
					<DropdownMenuSubTrigger inset>Start agent</DropdownMenuSubTrigger>
					<DropdownMenuSubContent className="w-44">
						<DropdownMenuItem>Claude Code</DropdownMenuItem>
						<DropdownMenuItem>Codex</DropdownMenuItem>
						<DropdownMenuItem>Gemini CLI</DropdownMenuItem>
						<DropdownMenuSeparator />
						<DropdownMenuItem>Manage agents…</DropdownMenuItem>
					</DropdownMenuSubContent>
				</DropdownMenuSub>
				<DropdownMenuSub>
					<DropdownMenuSubTrigger inset>Move to project</DropdownMenuSubTrigger>
					<DropdownMenuSubContent>
						<DropdownMenuItem>paradev</DropdownMenuItem>
						<DropdownMenuItem>docs-site</DropdownMenuItem>
					</DropdownMenuSubContent>
				</DropdownMenuSub>
				<DropdownMenuSeparator />
				<DropdownMenuItem inset variant="destructive">
					Delete task
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	),
	play: async () => {
		const body = within(document.body);
		await userEvent.click(
			await body.findByRole("menuitem", { name: "Start agent" }),
		);
		await waitFor(() =>
			expect(body.getByRole("menuitem", { name: "Codex" })).toBeVisible(),
		);
	},
};

export const SelectsItem: Story = {
	render: Default.render,
	play: async ({ canvasElement }) => {
		onArchive.mockClear();
		const body = within(document.body);
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "Workspace actions" }),
		);
		await waitFor(() => expect(body.getByRole("menu")).toBeVisible());
		await userEvent.click(body.getByRole("menuitem", { name: "Archive" }));
		await waitFor(() => expect(body.queryByRole("menu")).toBeNull());
		await expect(onArchive).toHaveBeenCalledTimes(1);
	},
};
