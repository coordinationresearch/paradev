import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	PromptInput,
	PromptInputProvider,
} from "@superset/ui/ai-elements/prompt-input";
import { type ComponentProps, useState } from "react";
import { useHotkeyOverridesStore } from "renderer/hotkeys/stores/hotkeyOverridesStore";
import type { FleetName } from "renderer/routes/_authenticated/_dashboard/fleet/utils/names";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import type { SlashCommand } from "./slash-commands";
import { TiptapPromptEditor } from "./TiptapPromptEditor";

const command = (name: string, description: string): SlashCommand => ({
	name,
	aliases: [],
	description,
	argumentHint: "",
	kind: "builtin",
	source: "builtin",
	entryKind: "command",
	trigger: "/",
});

const COMMANDS = [
	{
		...command("recompare", "Compare the pages again. ".repeat(30)),
		kind: "custom" as const,
	},
	command("clear", "Start a new session with empty context"),
	command("compact", "Compact the conversation to free context"),
	command("resume", "Resume a previous conversation"),
];

const NAMES: FleetName[] = [
	...["Core", "Timeline", "Fleet", "Prompt Library"].map(
		(name): FleetName => ({ kind: "project", id: name, name }),
	),
	...["Laptop", "Studio32", "Mac64"].map(
		(name): FleetName => ({ kind: "mac", id: name, name }),
	),
	{ kind: "model", id: "Opus", name: "Opus", hint: "Claude", image: "claude" },
	{ kind: "model", id: "Sol", name: "Sol", hint: "Codex", image: "codex" },
	...["Ana Ruiz", "Ben Ito", "Cleo Park"].map(
		(name): FleetName => ({ kind: "person", id: name, name }),
	),
];

const SESSIONS: FleetName[] = [
	["🔭 Market", "Brain"],
	["🎬 Core film", "Core"],
	["🐛 Sync bug", "Timeline"],
].map(([name = "", hint]) => ({
	kind: "session",
	id: name,
	name,
	hint,
	href: `https://app.example.com/workspaces/${hint}?host=h1`,
}));

const onStop = fn();
const onSend = fn();

const meta = {
	component: TiptapPromptEditor,
	args: {
		cwd: "/work/app",
		searchFiles: async () => [],
		slashCommands: COMMANDS,
		placeholder: "Ask to make changes",
	},
	decorators: [
		(Story) => (
			<div className="mt-60 w-[480px]">
				<PromptInputProvider>
					<PromptInput
						onSubmit={({ text }) => onSend(text)}
						onKeyDown={(event) => {
							if (event.key === "Escape") onStop();
						}}
					>
						<Story />
						<button type="submit">Send</button>
					</PromptInput>
				</PromptInputProvider>
			</div>
		),
	],
} satisfies Meta<typeof TiptapPromptEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

const CLEAR = "Start a new session with empty context";
const COMPACT = "Compact the conversation to free context";

async function typeInBox(canvasElement: HTMLElement, text: string) {
	const box = await waitFor(() => {
		const found = canvasElement.querySelector<HTMLElement>(
			"[contenteditable='true']",
		);
		if (!found) throw new Error("The editor isn't ready");
		return found;
	});
	await userEvent.click(box);
	await userEvent.keyboard(text);
	return box;
}

export const PickACommand: Story = {
	play: async ({ canvasElement }) => {
		const box = await typeInBox(canvasElement, "/comp");
		await within(document.body).findByText(COMPACT);
		await userEvent.keyboard("{Enter}");
		await waitFor(() => expect(box.textContent).toBe("/compact "));
	},
};

export const SlashReLeadsToResume: Story = {
	play: async ({ canvasElement }) => {
		const box = await typeInBox(canvasElement, "/re");
		await within(document.body).findByText("Resume a previous conversation");
		await userEvent.keyboard("{Enter}");
		await waitFor(() => expect(box.textContent).toBe("/resume "));
	},
};

export const EscapeClosesTheMenuFirst: Story = {
	play: async ({ canvasElement }) => {
		onStop.mockClear();
		await typeInBox(canvasElement, "/comp");
		await within(document.body).findByText(COMPACT);
		await userEvent.keyboard("{Escape}");
		await waitFor(() =>
			expect(within(document.body).queryByText(COMPACT)).toBeNull(),
		);
		await expect(onStop).not.toHaveBeenCalled();
		await userEvent.keyboard("{Escape}");
		await expect(onStop).toHaveBeenCalledTimes(1);
	},
};

export const EnterSendsACommandTypedInFull: Story = {
	play: async ({ canvasElement }) => {
		onSend.mockClear();
		await typeInBox(canvasElement, "/clear");
		await within(document.body).findByText(CLEAR);
		await userEvent.keyboard("{Enter}");
		await waitFor(() => expect(onSend).toHaveBeenCalledWith("/clear"));
	},
};

export const ACommandInASentenceIsPicked: Story = {
	play: async ({ canvasElement }) => {
		onSend.mockClear();
		const box = await typeInBox(canvasElement, "What does /clear");
		await within(document.body).findByText(CLEAR);
		await userEvent.keyboard("{Enter}");
		await waitFor(() => expect(box.textContent).toBe("What does /clear "));
		await expect(onSend).not.toHaveBeenCalled();
	},
};

export const ShiftEnterAddsALine: Story = {
	play: async ({ canvasElement }) => {
		const box = await typeInBox(canvasElement, "/comp");
		await within(document.body).findByText(COMPACT);
		await userEvent.keyboard("{Shift>}{Enter}{/Shift}");
		await waitFor(() =>
			expect(box.querySelectorAll("br, p").length).toBeGreaterThan(1),
		);
		await expect(box.textContent).toBe("/comp");
	},
};

const shownNames = () =>
	within(document.body)
		.queryAllByRole("option")
		.map((option) => option.textContent);

export const AtListsNames: Story = {
	args: { names: NAMES, readSessions: () => SESSIONS },
	play: async ({ canvasElement }) => {
		await typeInBox(canvasElement, "Ask @");
		await within(document.body).findByRole("option", { name: /Market/ });
		for (const group of ["Sessions", "Projects", "Macs", "Models", "People"])
			await within(document.body).findByRole("group", { name: group });
	},
};

export const PickANameAndSendIt: Story = {
	args: { names: NAMES },
	play: async ({ canvasElement }) => {
		onSend.mockClear();
		await typeInBox(canvasElement, "Also send to @prompt");
		await waitFor(() => expect(shownNames()).toEqual(["PPrompt Library"]));
		await userEvent.keyboard("{Enter}and @ana");
		await waitFor(() => expect(shownNames()).toEqual(["ARAna Ruiz"]));
		await userEvent.keyboard("{Tab}");
		await waitFor(() => expect(shownNames()).toEqual([]));
		await expect(onSend).not.toHaveBeenCalled();
		await userEvent.keyboard("{Enter}");
		await waitFor(() =>
			expect(onSend).toHaveBeenCalledWith(
				"Also send to @Prompt Library and @Ana Ruiz ",
			),
		);
	},
};

export const PickASessionAndSendIt: Story = {
	args: { names: NAMES, readSessions: () => SESSIONS },
	play: async ({ canvasElement }) => {
		onSend.mockClear();
		const box = await typeInBox(canvasElement, "Do what @mark");
		await waitFor(() => expect(shownNames()).toEqual(["B🔭 MarketBrain"]));
		await userEvent.keyboard("{Enter}did");
		await waitFor(() => expect(box.textContent).toBe("Do what 🔭 Market did"));
		await userEvent.keyboard("{Enter}");
		await waitFor(() =>
			expect(onSend).toHaveBeenCalledWith(
				"Do what [🔭 Market](https://app.example.com/workspaces/Brain?host=h1) did",
			),
		);
	},
};

export const EnterSendsAnUnknownName: Story = {
	args: { names: NAMES },
	play: async ({ canvasElement }) => {
		onSend.mockClear();
		await typeInBox(canvasElement, "Ask @nobody");
		await waitFor(() => expect(shownNames()).toEqual([]));
		await userEvent.keyboard("{Enter}");
		await waitFor(() => expect(onSend).toHaveBeenCalledWith("Ask @nobody"));
	},
};

function LateCommands(args: ComponentProps<typeof TiptapPromptEditor>) {
	const [slashCommands, setSlashCommands] = useState<SlashCommand[]>([]);
	return (
		<>
			<TiptapPromptEditor {...args} slashCommands={slashCommands} />
			<button type="button" onClick={() => setSlashCommands(COMMANDS)}>
				Load
			</button>
		</>
	);
}

export const CommandsArriveAfterTheSlash: Story = {
	render: (args) => <LateCommands {...args} />,
	play: async ({ canvasElement }) => {
		await typeInBox(canvasElement, "/comp");
		await expect(within(document.body).queryByText(COMPACT)).toBeNull();
		within(canvasElement).getByText("Load").click();
		await within(document.body).findByText(COMPACT);
	},
};

export const ArrowShortcutsLeaveTheBox: Story = {
	play: async ({ canvasElement }) => {
		const { overrides } = useHotkeyOverridesStore.getState();
		const heard: string[] = [];
		const onKeyDown = ({ key, shiftKey }: KeyboardEvent) => {
			if (key.startsWith("Arrow")) heard.push(shiftKey ? `shift+${key}` : key);
		};
		document.addEventListener("keydown", onKeyDown);
		try {
			useHotkeyOverridesStore.setState({
				overrides: {
					PREV_TAB: "meta+arrowleft",
					NEXT_RIGHT_SIDEBAR_TAB: "meta+shift+arrowright",
				},
			});
			await typeInBox(canvasElement, "hello");
			await userEvent.keyboard("{Meta>}{ArrowLeft}{ArrowRight}{/Meta}");
			await userEvent.keyboard(
				"{Meta>}{Shift>}{ArrowLeft}{ArrowRight}{/Shift}{/Meta}",
			);
			await expect(heard).toEqual(["ArrowLeft", "shift+ArrowRight"]);
		} finally {
			document.removeEventListener("keydown", onKeyDown);
			useHotkeyOverridesStore.setState({ overrides });
		}
	},
};
