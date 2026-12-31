import type { Meta, StoryObj } from "@storybook/react-vite";
import { freezeTime } from "renderer/lib/storybook/freezeTime";
import { expect } from "storybook/test";
import { FleetRowTimeColumn } from "../FleetRowTimeColumn";
import { FleetRowName } from "./FleetRowName";

const NAMES = [
	"🧮 Rounding errors 🟢 15m · done ~7:00",
	"🔎 Search filters 🟢 1h15m",
	"🔗 Broken links 🟠 3m",
	"🐛 Crash on launch 🔴 due now",
	"🧩 Icon set 🔴 5m late",
	"🎨 Dark mode ⚠️ limit",
	"🧾 Invoice totals ⏳ 3h",
	"📚 API guide",
];

function Rows({ open }: { open?: boolean }) {
	return (
		<div className="w-80 text-[13px]" data-testid="rows">
			{NAMES.map((name) => (
				<div
					key={name}
					data-fleet-open={open ? "here" : undefined}
					className="flex h-7 items-center gap-2 rounded-md px-4"
				>
					<FleetRowName
						name={name}
						className={open ? "text-foreground" : "text-foreground/80"}
					/>
					<FleetRowTimeColumn name={name} isNameBright={open} />
				</div>
			))}
		</div>
	);
}

const meta = {
	component: Rows,
	beforeEach: () => freezeTime(new Date(2026, 11, 30, 6, 10)),
} satisfies Meta<typeof Rows>;
export default meta;
type Story = StoryObj<typeof meta>;

const times = (root: HTMLElement) => [
	...root.querySelectorAll<HTMLElement>("[data-fleet-tone]"),
];

export const EachTimeInItsColor: Story = {
	play: async ({ canvasElement }) => {
		await expect(times(canvasElement).map((el) => el.textContent)).toEqual([
			"15m",
			"1.3h",
			"3m",
			"due now",
			"5m late",
			"limit",
			"3h",
		]);
		const colors = times(canvasElement).map((el) => getComputedStyle(el).color);
		await expect(new Set(colors).size).toBe(4);
		for (const el of times(canvasElement))
			await expect(getComputedStyle(el).opacity).toBe("0.56");
	},
};

export const WhiteOnTheOpenRow: Story = {
	args: { open: true },
	play: async ({ canvasElement }) => {
		for (const el of times(canvasElement))
			await expect(getComputedStyle(el).color).toBe("rgb(255, 255, 255)");
		for (const el of times(canvasElement))
			await expect(getComputedStyle(el).opacity).toBe("0.7");
	},
};
