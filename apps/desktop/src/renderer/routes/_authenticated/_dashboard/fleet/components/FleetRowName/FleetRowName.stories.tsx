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

const MARKED = [
	"🚨 👀 📝 PRs article edit 🔴 5m late",
	"🔥 🧵 Draft the launch thread ⏳ 20m",
	"⭐ 🏃 ✍️ Blind rebuild 🟢 1h15m",
	"⭐ 👀 Notes with no emoji ⏳ 3h",
];

function Rows({
	open,
	names = NAMES,
	prefix,
}: {
	open?: boolean;
	names?: string[];
	prefix?: string;
}) {
	return (
		<div className="w-80 text-[13px]" data-testid="rows">
			{names.map((name) => (
				<div
					key={name}
					data-fleet-open={open ? "here" : undefined}
					className="flex h-7 items-center gap-2 rounded-md px-4"
				>
					<FleetRowName
						name={name}
						prefix={prefix}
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

/** The mark is on the emoji's corner, so a marked name starts where its neighbors' do. */
export const Marked: Story = {
	args: { names: MARKED },
	play: async ({ canvasElement }) => {
		const marks = canvasElement.querySelectorAll("[data-fleet-row-mark]");
		await expect(marks.length).toBe(2);
		for (const mark of marks) {
			const line = mark.closest("[data-fleet-row-name]");
			if (!line) throw new Error("The mark is outside its name's line");
			await expect(mark.getBoundingClientRect().top).toBeGreaterThanOrEqual(
				line.getBoundingClientRect().top,
			);
		}
	},
};

/** A long project's name leaves the marked session its room. */
export const MarkedUnderALongProject: Story = {
	args: {
		names: MARKED.slice(0, 1),
		prefix: "a-very-long-project-name-with-no-place-to-break-it",
	},
	play: async ({ canvas, canvasElement }) => {
		const line = canvasElement.querySelector("[data-fleet-row-name]");
		const mark = canvasElement.querySelector("[data-fleet-row-mark]");
		if (!line || !mark) throw new Error("No marked name");
		const { left, width } = line.getBoundingClientRect();
		await expect(mark.getBoundingClientRect().right).toBeLessThan(
			left + width * 0.65,
		);
		await expect(canvas.getByText(/PRs article edit/)).toBeVisible();
	},
};
