import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { type ComponentProps, type ContextType, useState } from "react";
import { DROPDOWN_MENU_PARTS } from "renderer/lib/menuParts";
import { HostWorkspacesContext } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { expect, screen, userEvent } from "storybook/test";
import { useRecentSessionsStore } from "../../utils/recentSessions";
import { FleetMergeSub } from "./FleetMergeSub";

const session = (id: string, name: string, more = {}) => ({
	id,
	name,
	projectId: "fleet",
	hostId: "laptop",
	type: "worktree",
	archivedAt: null,
	...more,
});

const workspaces = {
	workspaces: [
		session("lag", "⌨️ Typing lag 🟢 1.5h"),
		session("cache", "👀 🔍 Zoom & cache ⏳ 5m"),
		session(
			"long",
			"🧪 A session whose name is much longer than the menu is wide 🟢 2h",
		),
		session("alone", "📬 Inbox 🟢 3m", { projectId: "memo" }),
		session("studio", "🎬 Video overlays 🟢 9m", { hostId: "studio" }),
	],
	isReady: true,
} as unknown as NonNullable<ContextType<typeof HostWorkspacesContext>>;

function OpenMenu(props: ComponentProps<typeof FleetMergeSub>) {
	useState(() =>
		useRecentSessionsStore.setState({ times: { long: 1, cache: 2 } }),
	);
	return (
		<HostWorkspacesContext.Provider value={workspaces}>
			<DropdownMenu defaultOpen>
				<DropdownMenuTrigger>Session</DropdownMenuTrigger>
				<DropdownMenuContent className="w-52">
					<FleetMergeSub {...props} />
					<DropdownMenuItem>Rename</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
		</HostWorkspacesContext.Provider>
	);
}

const meta = {
	component: FleetMergeSub,
	args: { parts: DROPDOWN_MENU_PARTS, workspaceId: "lag" },
	render: (args) => <OpenMenu {...args} />,
} satisfies Meta<typeof FleetMergeSub>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Its project's other sessions on its Mac, the one the user wrote to last first. */
export const ItsProjectsSessions: Story = {
	play: async () => {
		const trigger = await screen.findByRole("menuitem", {
			name: "Merge session into",
		});
		trigger.focus();
		await userEvent.keyboard("{ArrowRight}");
		const first = await screen.findByRole("menuitem", {
			name: "🔍 Zoom & cache",
		});
		const items = [
			...(first
				.closest('[role="menu"]')
				?.querySelectorAll('[role="menuitem"]') ?? []),
		].map((item) => item.textContent);
		await expect(items).toEqual([
			"🔍 Zoom & cache",
			"🧪 A session whose name is much longer than the menu is wide",
		]);
	},
};

/** The only session of its project there has nothing to merge into. */
export const NothingToMergeInto: Story = {
	args: { workspaceId: "alone" },
	play: async () => {
		await screen.findByRole("menuitem", { name: "Rename" });
		await expect(screen.getAllByRole("menuitem")).toHaveLength(1);
	},
};
