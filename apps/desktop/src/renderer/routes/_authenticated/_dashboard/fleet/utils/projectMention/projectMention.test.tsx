import { afterEach, describe, expect, mock, test } from "bun:test";
import type { ComposerMentionProvider } from "@superset/chat-ui/PromptInput";
import {
	type ComposerDraftSegment,
	PromptInput,
} from "@superset/chat-ui/PromptInput";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import {
	namesProject,
	PROJECT_MENTION_PROVIDER_ID,
	projectMentionProvider,
	promptText,
	withProjectMention,
} from "./projectMention";

const PROJECTS = [
	{ id: "p-timeline", name: "Timeline" },
	{ id: "p-core", name: "Core" },
	{ id: "p-brain", name: "Brain" },
	{ id: "p-community", name: "Community" },
];

let prompt: readonly ComposerDraftSegment[] = [];

function provider(onSelectProject = mock((_id: string | null) => {})) {
	return projectMentionProvider({
		projects: PROJECTS,
		title: "Project",
		noProjectLabel: "No project",
		onSelectProject,
		isNamed: () => namesProject(prompt),
		projectIcon: (project) => <span data-icon={project.id} />,
		noProjectIcon: <span />,
	});
}

const other = (id: string, trigger?: string): ComposerMentionProvider => ({
	id,
	title: id,
	priority: 1,
	trigger,
	source: {
		kind: "static",
		load: () => [{ id: `${id}:one`, label: `${id} entry`, select: () => {} }],
	},
});

describe("withProjectMention", () => {
	test("drops every provider on @ and keeps the others", () => {
		const project = provider();
		const ids = withProjectMention(project)([
			other("files"),
			other("pages", "@"),
			other("settings", "#"),
			other("commands", "/"),
		]).map((each) => each.id);
		expect(ids).toEqual(["settings", "commands", PROJECT_MENTION_PROVIDER_ID]);
	});

	test("lists projects in the pill's order, then No project", async () => {
		const { source } = provider();
		if (source.kind !== "static") throw new Error("expected a static source");
		const entries = await source.load(new AbortController().signal);
		expect(entries.map((entry) => entry.label)).toEqual([
			"Timeline",
			"Core",
			"Brain",
			"Community",
			"No project",
		]);
	});
});

describe("@ in the composer", () => {
	afterEach(() => {
		cleanup();
		prompt = [];
	});

	async function typeIn(typed: string, providers: ComposerMentionProvider[]) {
		const view = render(
			<PromptInput
				commands={[]}
				draft={{ segments: [{ type: "text", text: typed }], attachments: [] }}
				mentionProviders={providers}
				onDraftChange={(draft) => {
					prompt = draft.segments;
				}}
			/>,
		);
		const editable = view.container.querySelector(
			"[contenteditable]",
		) as HTMLElement;
		const node = editable.querySelector("[data-lexical-text]")?.firstChild;
		if (!node) throw new Error("draft text did not load");
		await act(async () => {
			editable.focus();
			document
				.getSelection()
				?.setBaseAndExtent(node, typed.length, node, typed.length);
			document.dispatchEvent(new Event("selectionchange"));
			await new Promise((resolve) => setTimeout(resolve, 50));
		});
		const options = () =>
			[...document.querySelectorAll('[role="option"]')].map(
				(option) => option.textContent ?? "",
			);
		const text = () => editable.textContent ?? "";
		return { editable, options, text };
	}

	test("opens the projects alone, filtered by the query, and Enter picks one and keeps its name", async () => {
		const onSelectProject = mock((_id: string | null) => {});
		const providers = withProjectMention(provider(onSelectProject))([
			other("files"),
		]);
		const typed = await typeIn("fix the build @co", providers);
		expect(typed.options()).toEqual(["Core", "Community"]);

		await act(async () => {
			fireEvent.keyDown(typed.editable, { key: "Enter", code: "Enter" });
			await new Promise((resolve) => setTimeout(resolve, 20));
		});
		expect(onSelectProject).toHaveBeenCalledWith("p-core");
		expect(typed.text().trim()).toBe("fix the build @Core");
		expect(promptText(prompt).trim()).toBe("fix the build @Core");
	});

	test("a second project keeps its name and doesn't pick", async () => {
		const onSelectProject = mock((_id: string | null) => {});
		const { source } = provider(onSelectProject);
		if (source.kind !== "static") throw new Error("expected a static source");
		const entries = await source.load(new AbortController().signal);
		const inserted: string[] = [];
		const pick = (label: string) =>
			entries
				.find((entry) => entry.label === label)
				?.select({
					insertChip: (chip) => {
						inserted.push(chip.serialized);
						prompt = [...prompt, { type: "chip", chip }];
					},
					attachFiles: () => {},
					openPanel: () => {},
					query: "",
				});
		pick("Core");
		pick("Brain");
		expect(inserted).toEqual(["@Core", "@Brain"]);
		expect(onSelectProject.mock.calls).toEqual([["p-core"]]);
		// Taking the first one out leaves the next free to pick.
		prompt = [];
		pick("Brain");
		expect(onSelectProject).toHaveBeenLastCalledWith("p-brain");
	});

	test("a bare @ lists every project with no Attach files row", async () => {
		const providers = withProjectMention(provider())([other("files")]);
		const typed = await typeIn("@", providers);
		expect(typed.options()).toEqual([
			"Timeline",
			"Core",
			"Brain",
			"Community",
			"No project",
		]);
	});

	test("Tab picks the highlighted project after an arrow key", async () => {
		const onSelectProject = mock((_id: string | null) => {});
		const providers = withProjectMention(provider(onSelectProject))([]);
		const typed = await typeIn("@", providers);
		await act(async () => {
			fireEvent.keyDown(typed.editable, {
				key: "ArrowDown",
				code: "ArrowDown",
			});
			await new Promise((resolve) => setTimeout(resolve, 20));
		});
		await act(async () => {
			fireEvent.keyDown(typed.editable, { key: "Tab", code: "Tab" });
			await new Promise((resolve) => setTimeout(resolve, 20));
		});
		expect(onSelectProject).toHaveBeenCalledWith("p-core");
		expect(typed.text().trim()).toBe("@Core");
		expect(promptText(prompt)).toBe("");
	});

	test("Escape closes the list and leaves the text", async () => {
		const onSelectProject = mock((_id: string | null) => {});
		const providers = withProjectMention(provider(onSelectProject))([]);
		const typed = await typeIn("@co", providers);
		await act(async () => {
			fireEvent.keyDown(typed.editable, { key: "Escape", code: "Escape" });
			await new Promise((resolve) => setTimeout(resolve, 20));
		});
		expect(typed.options()).toEqual([]);
		expect(onSelectProject).not.toHaveBeenCalled();
		expect(typed.text()).toBe("@co");
	});
});
