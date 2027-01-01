import type { Meta, StoryObj } from "@storybook/react-vite";
import { PromptInput } from "@superset/chat-ui/PromptInput";
import type {
	FleetLaunchReply,
	FleetLaunchRequest,
} from "main/lib/fleet-launch";
import { useState } from "react";
import { useNewWorkspaceDraftStore } from "renderer/stores/new-workspace-draft";
import { expect, fireEvent, userEvent, waitFor, within } from "storybook/test";
import { createLaunchRules } from "../../utils/launchRules";
import { FleetOverlayContext } from "../../utils/newWorkspaceOverlay";
import { useFleetLaunchRules } from "./useFleetLaunchRules";

const PROJECTS = ["Fleet", "Memo", "ParaFleet", "Brain", "Core"].map(
	(name) => ({ id: name, name }),
);

async function ask({ op }: FleetLaunchRequest): Promise<FleetLaunchReply> {
	return op === "rank"
		? { op, projects: PROJECTS }
		: { op: "route", can: ["route", "rank"], mac: null };
}

function Overlay() {
	const [rules] = useState(() => createLaunchRules({ ask }));
	const [projectId, setProjectId] = useState("Fleet");
	const updateDraft = useNewWorkspaceDraftStore((state) => state.updateDraft);
	const { composer, list } = useFleetLaunchRules({
		hostId: "here",
		projectId,
		isProjectPending: false,
		projects: PROJECTS,
		onSelectProject: setProjectId,
		rules,
	});
	return (
		<div data-fleet-new-workspace="" className="w-[640px] rounded-2xl border">
			<PromptInput
				ref={composer}
				onDraftChange={({ segments }) => updateDraft({ promptDraft: segments })}
				onSubmit={() => false}
				mentionProviders={[]}
				commands={[]}
			/>
			{list}
		</div>
	);
}

const meta = {
	component: Overlay,
	beforeEach: () => useNewWorkspaceDraftStore.getState().resetDraft(),
	decorators: [
		(Story) => (
			<FleetOverlayContext.Provider value={true}>
				<div className="p-6">
					<Story />
				</div>
			</FleetOverlayContext.Provider>
		),
	],
} satisfies Meta<typeof Overlay>;

export default meta;
type Story = StoryObj<typeof meta>;

const picked = (canvas: HTMLElement) =>
	canvas
		.querySelector("[data-fleet-listed-project][aria-pressed=true]")
		?.getAttribute("data-fleet-listed-project");

async function type(canvas: HTMLElement, keys: string) {
	const prompt = await within(canvas).findByRole("textbox");
	await userEvent.click(prompt);
	await userEvent.keyboard(keys);
	await waitFor(() => expect(picked(canvas)).toBe("Fleet"));
}

export const ArrowsPickAProject: Story = {
	play: async ({ canvasElement }) => {
		await type(canvasElement, "dfd");
		await userEvent.keyboard("{ArrowDown}{ArrowDown}");
		await waitFor(() => expect(picked(canvasElement)).toBe("ParaFleet"));
		await userEvent.keyboard("{ArrowUp}");
		await waitFor(() => expect(picked(canvasElement)).toBe("Memo"));
		// With words selected, an arrow is the prompt's own.
		document.getSelection()?.modify("extend", "backward", "word");
		await expect(isTaken("ArrowDown")).toBe(false);
	},
};

const isTaken = (key: string) =>
	!fireEvent.keyDown(document.activeElement ?? document.body, { key });

/** A simulated key doesn't move the caret, so the browser's own line step does. */
const upTwiceThenDown = async (canvas: HTMLElement) => {
	await expect(isTaken("ArrowUp")).toBe(false);
	document.getSelection()?.modify("move", "backward", "line");
	await expect(isTaken("ArrowUp")).toBe(true);
	await waitFor(() => expect(picked(canvas)).toBe("Core"));
	await expect(isTaken("ArrowDown")).toBe(true);
	await waitFor(() => expect(picked(canvas)).toBe("Fleet"));
	// Any other key gives ↓ its line back.
	isTaken("ArrowRight");
	await expect(isTaken("ArrowDown")).toBe(false);
};

export const ArrowsInAPromptOfTwoLines: Story = {
	play: async ({ canvasElement }) => {
		await type(
			canvasElement,
			"The arrows do nothing{Shift>}{Enter}{/Shift}in New Workspace",
		);
		await upTwiceThenDown(canvasElement);
	},
};

export const ArrowsFromAnEmptyLastLine: Story = {
	play: async ({ canvasElement }) => {
		await type(canvasElement, "The arrows do nothing{Shift>}{Enter}{/Shift}");
		await upTwiceThenDown(canvasElement);
	},
};

/** The caret at the end and the start of a paragraph that wraps, named by its place among the nodes. */
export const ArrowUpInAWrappedPrompt: Story = {
	play: async ({ canvasElement }) => {
		await type(
			canvasElement,
			"The arrows do nothing in New Workspace. ".repeat(5),
		);
		const line = canvasElement.querySelector("[role=textbox] > p");
		if (!line) throw new Error("no line");
		document.getSelection()?.collapse(line, line.childNodes.length);
		await expect(isTaken("ArrowUp")).toBe(false);
		await expect(isTaken("ArrowDown")).toBe(true);
		const prompt = line.parentElement;
		document.getSelection()?.collapse(prompt, 0);
		await expect(isTaken("ArrowDown")).toBe(false);
	},
};
