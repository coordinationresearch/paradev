import type { Meta, StoryObj } from "@storybook/react-vite";
import type { CSSProperties } from "react";
import { PagesBehind } from "./PagesBehind";

const meta = {
	component: PagesBehind,
	args: { since: new Date(2026, 11, 30, 18, 49).getTime() },
	decorators: [
		(Story) => (
			<div
				className="h-32 w-80 rounded-md border border-border bg-background"
				style={{ "--tab-bar-inset": "34px" } as CSSProperties}
			>
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof PagesBehind>;
export default meta;

export const AfterASleep: StoryObj<typeof meta> = {};
