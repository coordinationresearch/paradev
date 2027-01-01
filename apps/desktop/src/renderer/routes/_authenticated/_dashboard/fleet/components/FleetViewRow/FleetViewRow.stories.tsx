import type { Meta, StoryObj } from "@storybook/react-vite";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { SidebarStoryFrame } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarStoryFrame";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { useFleetSettings } from "../../utils/fleetSettings";
import { FleetViewRow } from "./FleetViewRow";

const meta = {
	component: FleetViewRow,
	args: { side: "bottom" },
	beforeEach: () => {
		const settings = useFleetSettings.getState();
		useFleetSettings.setState({ rowHeight: "compact" });
		const cleanUp = prepareSidebarStory();
		return () => {
			cleanUp();
			useFleetSettings.setState(settings);
		};
	},
	decorators: [
		(Story) => (
			<SidebarStoryFrame>
				<Story />
			</SidebarStoryFrame>
		),
	],
} satisfies Meta<typeof FleetViewRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PicksARowHeight: Story = {
	play: async ({ canvasElement }) => {
		await userEvent.click(
			await within(canvasElement).findByRole("button", { name: "View" }),
		);
		const popover = await within(canvasElement.ownerDocument.body).findByRole(
			"dialog",
		);
		const choices = within(
			within(popover).getByRole("group", { name: "Row height" }),
		);
		await expect(choices.getByRole("radio", { name: "Compact" })).toBeChecked();
		const detailed = choices.getByRole("radio", { name: "Detailed" });
		await userEvent.click(detailed);
		await waitFor(() => expect(detailed).toBeChecked());
		await expect(useFleetSettings.getState().rowHeight).toBe("detailed");
		await expect(popover).toBeVisible();
		await expect(popover.scrollWidth).toBe(popover.clientWidth);
	},
};
