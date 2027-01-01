import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { ChatImageGalleryProvider } from "../../../../providers/ChatImageGalleryProvider";
import {
	type ReadStepPicture,
	StepPicturesProvider,
} from "../../../../providers/StepPicturesProvider";
import { galleryImages } from "../../../../utils/galleryImages";
import { MessageRowStoryHost } from "../../../../utils/messageRowStories";
import { toolCall } from "../../fixtures";
import {
	expectLaidOut,
	finishAnimations,
	NARROW_PANE,
	paneDecorator,
} from "../../storyChecks";
import { ToolCallRow } from "../../ToolCallRow";

const drawing = (width: number, height: number) =>
	new Blob(
		[
			`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 1200 750" preserveAspectRatio="xMidYMid slice"><rect width="1200" height="750" fill="#f4f1ea"/><rect x="48" y="48" width="280" height="654" rx="20" fill="#e3ddd0"/><rect x="376" y="48" width="776" height="72" rx="16" fill="#d8643a"/><rect x="376" y="168" width="776" height="240" rx="20" fill="#fff"/><rect x="376" y="456" width="364" height="246" rx="20" fill="#fff"/><rect x="788" y="456" width="364" height="246" rx="20" fill="#fff"/></svg>`,
		],
		{ type: "image/svg+xml" },
	);

const looked = (size: { width?: number; height?: number }) =>
	toolCall({
		id: "tool-looked",
		title: "Read checkout-after.png",
		toolKind: "read",
		toolName: "Read",
		content: [],
		attachments: [
			{
				type: "step_picture",
				at: 4096,
				index: 0,
				name: "checkout-after.png",
				mimeType: "image/svg+xml",
				...size,
			},
		],
	});

const withPictures =
	(read: ReadStepPicture): Decorator =>
	(Story, { args }) => (
		<MessageRowStoryHost>
			<StepPicturesProvider chatId="story" read={read}>
				<ChatImageGalleryProvider
					images={galleryImages([
						{
							kind: "item",
							key: "row",
							groupStart: true,
							item: args.item as ReturnType<typeof looked>,
						},
					])}
				>
					<Story />
				</ChatImageGalleryProvider>
			</StepPicturesProvider>
		</MessageRowStoryHost>
	);

const reading = withPictures(() => new Promise(() => {}));

const meta = {
	component: ToolCallRow,
	args: { item: looked({ width: 1200, height: 750 }) },
	decorators: [paneDecorator],
} satisfies Meta<typeof ToolCallRow>;

export default meta;
type Story = StoryObj<typeof meta>;

async function openStep(canvasElement: HTMLElement) {
	const canvas = within(canvasElement);
	await userEvent.click(
		canvas.getByRole("button", { name: "Read checkout-after.png" }),
	);
	return canvas;
}

const findPicture = (canvas: ReturnType<typeof within>) =>
	canvas.findByRole("button", { name: "Preview checkout-after.png" });

/** Pressing the step shows the whole picture, and pressing that shows it full size. */
export const Opened: Story = {
	decorators: [withPictures(async () => drawing(1200, 750))],
	play: async ({ canvasElement }) => {
		const canvas = await openStep(canvasElement);
		const picture = await findPicture(canvas);
		await expectLaidOut(canvasElement);
		await userEvent.click(picture);
		const preview = await within(document.body).findByRole("dialog");
		await waitFor(() => expect(preview).toBeVisible());
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(picture).toHaveFocus());
	},
};

/** The room is there before the picture is, so nothing below moves when it comes. */
export const Reading: Story = {
	decorators: [reading],
	play: async ({ canvasElement }) => {
		await openStep(canvasElement);
		await finishAnimations(canvasElement);
		const room = canvasElement.querySelector(".animate-pulse");
		const { width = 0, height = 0 } = room?.getBoundingClientRect() ?? {};
		await expect(width / height).toBeCloseTo(1200 / 750, 1);
	},
};

/** A tall phone screenshot is fitted whole. */
export const TallInANarrowPane: Story = {
	args: { item: looked({ width: 590, height: 1280 }) },
	parameters: { paneWidth: NARROW_PANE },
	decorators: [withPictures(async () => drawing(590, 1280))],
	play: async ({ canvasElement }) => {
		const canvas = await openStep(canvasElement);
		await findPicture(canvas);
		await expectLaidOut(canvasElement);
	},
};

/** A GIF or WebP comes without its size, so its room takes the shape once it's read. */
export const SizeNotKnown: Story = {
	args: { item: looked({}) },
	decorators: [withPictures(async () => drawing(900, 300))],
	play: async ({ canvasElement }) => {
		const picture = await findPicture(await openStep(canvasElement));
		await waitFor(() => {
			const { width, height } = picture.getBoundingClientRect();
			expect(width / height).toBeCloseTo(3, 1);
		});
	},
};

/** The agent's Mac no longer has the session's file. */
export const Gone: Story = {
	decorators: [withPictures(async () => null)],
	play: async ({ canvasElement }) => {
		const canvas = await openStep(canvasElement);
		await waitFor(() =>
			expect(canvas.getByText("Could not load image")).toBeVisible(),
		);
	},
};
