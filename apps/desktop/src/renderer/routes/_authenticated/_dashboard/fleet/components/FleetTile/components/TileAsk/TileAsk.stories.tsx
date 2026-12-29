import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import type { GridAnswer } from "../../../../hooks/useGridAnswer";
import type { SessionCard } from "../../../../utils/sessionCard";
import { TileAsk } from "./TileAsk";

const ANSWER: GridAnswer = {
	label: "Yes to all",
	sending: null,
	isTyping: false,
	draft: "",
	isOldDraft: false,
	write: fn(),
	answer: fn(() => true),
	submit: fn(),
};
const CARD: SessionCard = {
	stage: "quick",
	title: "Ship the alert",
	icon: "⚡",
	asks: [
		{
			n: 1,
			title: "Alert sound",
			body: "Ship the quieter alert sound to everyone now?",
			rec: "Yes, today",
		},
	],
	text: "",
	unverified: "",
	above: "",
	quick: { label: "Yes", text: "Yes" },
	canReply: true,
	time: "waiting 12m",
	tone: "waited",
	asked: "",
};

const meta = {
	title: "Desktop/Fleet/TileAsk",
	component: TileAsk,
	parameters: { layout: "centered" },
	decorators: [
		(Story) => (
			<div className="flex h-24 w-[820px] flex-col justify-end bg-background">
				<Story />
			</div>
		),
	],
	args: { card: CARD, answer: { ...ANSWER, label: "Yes" } },
} satisfies Meta<typeof TileAsk>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OneQuestion: Story = {
	play: async ({ canvasElement, args }) => {
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: /Yes/ }),
		);
		await expect(args.answer.answer).toHaveBeenCalled();
	},
};

export const SeveralQuestions: Story = {
	args: {
		card: {
			...CARD,
			asks: ["Where to round", "Old invoices", "Refunds"].map((title, n) => ({
				n: n + 1,
				title,
				body: "",
				rec: "",
			})),
		},
		answer: ANSWER,
	},
};

export const WritingHisOwn: Story = {
	args: { answer: { ...ANSWER, isTyping: true } },
};

export const NothingToSend: Story = {
	args: { answer: { ...ANSWER, label: null } },
};

export const Sending: Story = {
	args: { answer: { ...ANSWER, sending: "Sending “Yes”" } },
};
