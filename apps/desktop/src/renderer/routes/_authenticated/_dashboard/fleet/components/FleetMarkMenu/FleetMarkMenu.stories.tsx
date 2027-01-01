import type { Meta, StoryObj } from "@storybook/react-vite";
import type { UseHostWorkspacesResult } from "renderer/hooks/host-workspaces/useHostWorkspaces";
import { SidebarStoryFrame } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarStoryFrame";
import { HostWorkspacesContext } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { FleetMarkMenu } from "./FleetMarkMenu";

const ID = "here";

function Session({ name, onClosed }: { name: string; onClosed: () => void }) {
	const row = { id: ID, name, tags: [], archivedAt: null };
	const value = {
		workspaces: [row],
		archivedWorkspaces: [],
		findWorkspace: (id: string) => (id === ID ? row : undefined),
		isReady: true,
		hostsSettled: true,
		cache: { resolveHostUrl: () => null, isSandboxHost: () => false },
	} as unknown as UseHostWorkspacesResult;
	return (
		<SidebarStoryFrame>
			<HostWorkspacesContext.Provider value={value}>
				<div className="flex h-40 w-64 items-end bg-background p-3">
					<FleetMarkMenu workspaceId={ID} onClosed={onClosed} />
				</div>
			</HostWorkspacesContext.Provider>
		</SidebarStoryFrame>
	);
}

const meta = {
	component: Session,
	args: { name: "🧾 Receipts 🟢 12m", onClosed: fn() },
} satisfies Meta<typeof Session>;

export default meta;
type Story = StoryObj<typeof meta>;

const opensTo =
	(label: string, items: string[]): Story["play"] =>
	async ({ canvasElement }) => {
		await userEvent.click(
			await within(canvasElement).findByRole("button", { name: label }),
		);
		await waitFor(() =>
			expect(
				screen
					.getAllByRole("menuitem")
					.map((item) => item.firstChild?.nextSibling?.textContent),
			).toEqual(items),
		);
	};

/** The menu has only what changes something, as on the iPhone. */
export const NotMarked: Story = {
	play: opensTo("Mark session", ["Mark urgent", "Mark important"]),
};
export const Urgent: Story = {
	args: { name: "🚨 🏃 🧾 Receipts 🟢 12m" },
	play: opensTo("Marked urgent", ["Mark important", "Clear mark"]),
};
export const Important: Story = {
	args: { name: "⭐ 🏃 🧾 Receipts 🟢 12m" },
	play: opensTo("Marked important", ["Mark urgent", "Clear mark"]),
};

/** Leaving the menu hands the keyboard to the message box. */
export const Closed: Story = {
	play: async (context) => {
		await NotMarked.play?.(context);
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(context.args.onClosed).toHaveBeenCalled());
	},
};
