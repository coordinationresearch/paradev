import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	expectInside,
	expectNoPageScroll,
	NARROW_PANE,
	paneOf,
	storyPane,
} from "../../utils/chatStoryKit";
import {
	SQUARE,
	UNBROKEN,
} from "../WebsiteHoverCard/components/WebsitePreviewCard/fixtures";
import { POST, POST_URL, SITE, SITE_URL } from "./fixtures";
import type { WebLinkPost } from "./types";
import { WebLinkCard } from "./WebLinkCard";

const meta = {
	component: WebLinkCard,
	decorators: [paneOf(560)],
	args: { preview: POST, url: POST_URL },
} satisfies Meta<typeof WebLinkCard>;

export default meta;
type Story = StoryObj<typeof meta>;

const post = (change: Partial<WebLinkPost>) => ({
	...POST,
	image: null,
	post: { ...(POST.post as WebLinkPost), ...change },
});

export const Post: Story = {};

export const PostWithoutPicture: Story = {
	args: {
		preview: post({
			photos: 0,
			quote: { handle: "babbage", text: "It computes. That is all." },
		}),
	},
};

export const Article: Story = {
	args: {
		preview: post({
			text: "",
			article: {
				title: "On the Analytical Engine",
				text: "It has no pretensions to originate anything.",
			},
		}),
	},
};

export const Video: Story = {
	args: {
		preview: { ...SITE, isVideo: true },
		url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
	},
};

export const Site: Story = { args: { preview: SITE, url: SITE_URL } };

export const SiteWithLogo: Story = {
	args: { preview: { ...SITE, image: { ...SQUARE } }, url: SITE_URL },
};

export const TitleOnly: Story = {
	args: {
		preview: { ...SITE, description: null, image: null, iconDataUrl: null },
		url: SITE_URL,
	},
};

export const LongNarrow: Story = {
	decorators: [paneOf(NARROW_PANE)],
	args: {
		preview: {
			...POST,
			post: {
				...(POST.post as WebLinkPost),
				name: UNBROKEN,
				handle: UNBROKEN,
				text: UNBROKEN.repeat(4),
				quote: { handle: "babbage", text: UNBROKEN },
			},
		},
	},
	play: async ({ canvasElement }) => {
		const pane = storyPane(canvasElement);
		await expectInside(pane, pane.querySelectorAll("a, a span, a img"));
		await expectNoPageScroll(canvasElement);
	},
};
