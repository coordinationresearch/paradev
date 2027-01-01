import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { StageCardPage } from "./components/StageCardPage";
import { StageCard } from "./StageCard";

const PICTURE = `data:image/svg+xml,${encodeURIComponent(
	'<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#1c1c1c"/><path d="M24 40h150M24 70h270M24 100h220" stroke="#8a8a8a" stroke-width="10"/></svg>',
)}`;
const openPage = fn();

const meta = {
	component: StageCard,
	args: { stage: "review", time: "12 min", words: "" },
	decorators: [
		(Story) => (
			<div className="w-[420px] max-w-full p-4">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof StageCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Review: Story = {
	args: {
		purpose:
			"You asked for the billing page in dark mode, with the same cards as the light one.",
		words: "Does the text read well in **both** themes?",
		children: (
			<StageCardPage
				title="Dark billing: verify"
				picture={PICTURE}
				onOpen={openPage}
			/>
		),
	},
	play: async ({ canvasElement }) => {
		await userEvent.click(
			within(canvasElement).getByRole("button", {
				name: "Dark billing: verify",
			}),
		);
		await expect(openPage).toHaveBeenCalled();
		const drawn = within(canvasElement);
		for (const part of ["Review", /Does the text read well/])
			await expect(drawn.getByText(part)).toHaveStyle({
				fontSize: "14px",
				lineHeight: "20px",
			});
	},
};

export const ReviewWithoutAPicture: Story = {
	args: {
		words: "The page has both themes.",
		children: (
			<StageCardPage
				title="A page whose title runs on for longer than the card has room for on one line, and then for longer than it has on two"
				onOpen={openPage}
			/>
		),
	},
};

export const Quick: Story = {
	args: {
		stage: "quick",
		words: "Should a declined card retry after 1 day instead of 3? Say yes.",
	},
};

export const WithItsPurpose: Story = {
	args: {
		stage: "quick",
		purpose:
			"You asked why **declined cards** retry so late, and for a shorter wait on the first retry.",
		words: "Should a declined card retry after 1 day instead of 3? Say yes.",
	},
};

export const Running: Story = {
	args: {
		stage: "running",
		time: "15m left, done in ~50m",
		exactTime: "Until Dec 30, 2026 at 1:02 AM, done ~1:40 AM",
		words: "The retry tests, then `bun run build`.",
	},
};

export const Done: Story = {
	args: { stage: "done", time: "3h", words: "The crash is fixed in 2.4.1." },
};
