import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, within } from "storybook/test";
import {
	useWorkspaceMoveProgressStore,
	type WorkspaceMoveProgress,
} from "../../stores/workspaceMoveProgressStore";
import { WorkspaceMoveToast } from "./WorkspaceMoveToast";

const move: WorkspaceMoveProgress = {
	id: "move-1",
	workspaceMoveId: null,
	name: "Billing page",
	destination: "Studio",
	toCloud: false,
	stayed: [],
	stayedTerminals: [],
	notRestartedTerminals: [],
	terminalsPending: false,
	open: null,
	stage: "saving",
	chats: null,
	error: null,
	failedDuring: null,
	retry: null,
	cancel: fn(),
};

const meta = {
	component: WorkspaceMoveToast,
	args: { moveId: move.id },
	parameters: { layout: "centered" },
} satisfies Meta<typeof WorkspaceMoveToast>;

export default meta;
type Story = StoryObj<typeof meta>;

function moveStory(patch: Partial<WorkspaceMoveProgress>, button: string) {
	const id = `move-${button}`;
	return {
		args: { moveId: id },
		beforeEach: () => {
			useWorkspaceMoveProgressStore.getState().start({ ...move, ...patch, id });
			return () => useWorkspaceMoveProgressStore.getState().remove(id);
		},
		play: async ({ canvasElement }) => {
			await expect(
				within(canvasElement).getByRole("button", { name: button }),
			).toBeVisible();
		},
	} satisfies Story;
}

export const Saving: Story = moveStory({}, "Cancel move");

export const Moved: Story = moveStory(
	{ stage: "ready", cancel: null, open: fn() },
	"Open",
);

export const Failed: Story = moveStory(
	{
		stage: "failed",
		cancel: null,
		error: "disk full",
		failedDuring: "creating",
		retry: fn(),
	},
	"Try again",
);
