import type { Meta, StoryObj } from "@storybook/react-vite";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import { useFleetSettings } from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetSettings";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { FleetSettings } from "./FleetSettings";

const meta = {
	component: FleetSettings,
	args: { visibleItems: null },
	beforeEach: () => {
		useFleetSettings.setState({ showsMacs: false });
	},
	decorators: [
		(Story) => (
			<StoryRouter initialPath="/settings/fleet">
				<Story />
			</StoryRouter>
		),
	],
} satisfies Meta<typeof FleetSettings>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TurnsTheMacsOn: Story = {
	play: async ({ canvasElement }) => {
		const toggle = await within(canvasElement).findByRole("switch", {
			name: "Show each session's Mac",
		});
		await expect(toggle).not.toBeChecked();
		await userEvent.click(toggle);
		await waitFor(() => expect(toggle).toBeChecked());
		await expect(useFleetSettings.getState().showsMacs).toBe(true);
	},
};
