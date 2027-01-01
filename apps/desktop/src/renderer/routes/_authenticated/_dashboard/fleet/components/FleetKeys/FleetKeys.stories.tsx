import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { FleetKeys } from "./FleetKeys";

const meta = {
	component: FleetKeys,
	args: { keys: "⌃⌥O" },
} satisfies Meta<typeof FleetKeys>;

export default meta;
type Story = StoryObj<typeof meta>;

export const EveryTone: Story = {
	render: () => (
		<div className="flex flex-col items-start gap-3 p-4 text-sm">
			<FleetKeys keys="⌃⌥O" />
			<FleetKeys keys={"⌥↩\uFE0E"} tone="main" />
			<span className="rounded-full bg-[#0078ff] px-2.5 py-1">
				<FleetKeys keys={"↩\uFE0E"} tone="onBlue" />
			</span>
			<FleetKeys keys="⌘2–4" />
			<FleetKeys keys="⌘⇧F" />
		</div>
	),
	play: async ({ canvasElement }) => {
		const caps = [...canvasElement.querySelectorAll("kbd")];
		await expect(caps).toHaveLength(12);
		for (const cap of caps) {
			const { width, height } = cap.getBoundingClientRect();
			await expect([width, height]).toEqual([15, 15]);
			// Another line height moves the key off the cap's center.
			await expect(getComputedStyle(cap).lineHeight).toBe("13px");
		}
	},
};
