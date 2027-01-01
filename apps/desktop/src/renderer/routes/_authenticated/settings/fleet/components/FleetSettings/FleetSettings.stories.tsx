import type { Meta, StoryObj } from "@storybook/react-vite";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import { useFleetSettings } from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetSettings";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { FleetSettings } from "./FleetSettings";

const meta = {
	component: FleetSettings,
	args: { visibleItems: null },
	beforeEach: () => {
		useFleetSettings.setState({
			showsMacs: false,
			translucency: "max",
			rowHeight: "compact",
		});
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

export const PicksATranslucency: Story = {
	play: async ({ canvasElement }) => {
		const choices = within(
			await within(canvasElement).findByRole("group", { name: "Translucency" }),
		);
		const max = choices.getByRole("radio", { name: "Max" });
		await expect(max).toBeChecked();
		await userEvent.click(max);
		await expect(max).toBeChecked();
		await userEvent.click(choices.getByRole("radio", { name: "Low" }));
		await waitFor(() =>
			expect(useFleetSettings.getState().translucency).toBe("low"),
		);
	},
};

export const PicksARowHeight: Story = {
	play: async ({ canvasElement }) => {
		const choices = within(
			await within(canvasElement).findByRole("group", {
				name: "Sidebar row height",
			}),
		);
		await expect(choices.getByRole("radio", { name: "Compact" })).toBeChecked();
		await userEvent.click(choices.getByRole("radio", { name: "Normal" }));
		await waitFor(() =>
			expect(useFleetSettings.getState().rowHeight).toBe("normal"),
		);
	},
};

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
