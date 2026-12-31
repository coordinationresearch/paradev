import { afterAll, afterEach, beforeEach, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type {
	FleetLaunchReply,
	FleetLaunchRequest,
} from "main/lib/fleet-launch";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
const { StrictMode, useState } = await import("react");
const { act, cleanup, render } = await import("@testing-library/react");
const { PromptInput } = await import("@superset/chat-ui/PromptInput");
const { CLOUD_HOST_ID } = await import("@superset/shared/host-routing");
const { useNewWorkspaceDraftStore } = await import(
	"renderer/stores/new-workspace-draft"
);
const { useConsumeHostIntent } = await import(
	"renderer/routes/_authenticated/components/DashboardNewWorkspaceModal/components/NewWorkspaceScreen/hooks/useConsumeHostIntent"
);
const { createLaunchRules } = await import("../../utils/launchRules");
const { FleetOverlayContext, useNewWorkspaceOverlayStore } = await import(
	"../../utils/newWorkspaceOverlay"
);
const { useFleetKeepDraft } = await import("../useFleetKeepDraft");
const { useFleetLaunchRules } = await import("./useFleetLaunchRules");

// Bun's createObjectURL refuses happy-dom's File, and the composer previews images with it.
const { createObjectURL, revokeObjectURL } = URL;
URL.createObjectURL = () => "blob:shot";
URL.revokeObjectURL = () => {};

afterEach(cleanup);
afterAll(async () => {
	Object.assign(URL, { createObjectURL, revokeObjectURL });
	if (!alreadyRegistered) await GlobalRegistrator.unregister();
});
beforeEach(() => useNewWorkspaceDraftStore.getState().resetDraft());

const LEFT_AFTER_MS = 20;
const ANSWERS: Record<FleetLaunchRequest["op"], FleetLaunchReply> = {
	route: {
		op: "route",
		can: ["route", "shots", "note", "guess"],
		mac: {
			hostId: "there",
			label: "There",
			from: "here",
			fromLabel: "Here",
			why: "over-cap",
		},
	},
	shots: {
		op: "shots",
		shots: [
			{
				name: "Shot.png",
				app: null,
				bundleId: null,
				type: "image/png",
				data: btoa("png"),
			},
		],
	},
	note: { op: "note", placed: false },
	guess: {
		op: "guess",
		project: { id: "planner", name: "Planner" },
		sure: true,
		source: "model",
	},
	rank: { op: "rank", projects: [] },
	"open-action": { op: "open-action", opened: true },
	"open-send": { op: "open-send", result: "sent" },
	"open-hide": { op: "open-hide" },
	"open-words": { op: "open-words", words: true },
	answer: { op: "answer", sent: true, why: null, uncertain: false },
};
const PROJECTS = [
	{ id: "project", name: "Project" },
	{ id: "planner", name: "Planner" },
];

function launcher(
	answers = ANSWERS,
	opensOn: string | null = "project",
	projects = PROJECTS,
) {
	const asked: FleetLaunchRequest[] = [];
	const saved: string[] = [];
	const rules = createLaunchRules({
		ask: async (request) => {
			asked.push(request);
			return answers[request.op];
		},
		leftAfterMs: LEFT_AFTER_MS,
	});
	const sends: {
		current: Pick<
			ReturnType<typeof useFleetLaunchRules>,
			"holdSend" | "heldSend" | "releaseSend"
		> | null;
	} = { current: null };
	const ops = (op: string) => asked.filter((request) => request.op === op);

	function Overlay({ hostId = "there" }: { hostId?: string }) {
		const [intent, setIntent] = useState<string | null>("here");
		const [projectId, setProjectId] = useState(opensOn);
		const resetKey = useNewWorkspaceDraftStore((state) => state.resetKey);
		const updateDraft = useNewWorkspaceDraftStore((state) => state.updateDraft);
		useConsumeHostIntent({
			isOpen: true,
			intentHostId: intent,
			saveHost: (next) => {
				if (!rules.pickHost(next)) saved.push(next);
			},
			clearIntent: () => setIntent(null),
		});
		const { composer, chip, moved, list, ...send } = useFleetLaunchRules({
			hostId,
			projectId,
			isProjectPending: false,
			projects,
			onSelectProject: (id) => {
				rules.pickProject();
				setProjectId(id);
			},
			rules,
		});
		sends.current = send;
		const { promptDraft, promptAttachments } =
			useNewWorkspaceDraftStore.getState();
		return (
			<div data-fleet-new-workspace="">
				<PromptInput
					key={resetKey}
					ref={composer}
					draft={{ segments: promptDraft, attachments: promptAttachments }}
					onDraftChange={useFleetKeepDraft(resetKey, updateDraft)}
					onSubmit={() => false}
					mentionProviders={[]}
					commands={[]}
				/>
				{moved && <i>{`${moved.label}: ${moved.why}`}</i>}
				{chip}
				{list}
			</div>
		);
	}

	/** Opens the overlay in StrictMode, which runs each effect twice. */
	async function open(hostId?: string, inOverlay = true) {
		rules.open("here");
		const view = render(
			<StrictMode>
				<FleetOverlayContext.Provider value={inOverlay}>
					<Overlay hostId={hostId} />
				</FleetOverlayContext.Provider>
			</StrictMode>,
		);
		await settled();
		return view;
	}
	return { rules, asked, saved, ops, open, sends };
}

const settled = () =>
	act(() => new Promise((resolve) => setTimeout(resolve, LEFT_AFTER_MS * 3)));
const held = () =>
	useNewWorkspaceDraftStore
		.getState()
		.promptAttachments.map(({ file }) => file.name);

test("an opening asks once, attaches the screenshot and hands on the Mac's move", async () => {
	const { rules, saved, ops, open } = launcher();
	const view = await open();
	expect(ops("route")).toEqual([
		{ op: "route", from: "here", project: "project" },
	]);
	expect(held()).toEqual(["Shot.png"]);
	expect(view.container.textContent).toContain("There: over-cap");
	// The overlay saved the opener's host itself, so the launcher still chooses.
	expect(new Set(saved)).toEqual(new Set(["here"]));
	expect(rules.useStore.getState().pickedHost).toBeNull();
	act(() => expect(rules.pickHost("picked")).toBe(true));
	expect(view.container.textContent).not.toContain("There:");
});

test("reopening on a kept draft reports nothing used and attaches nothing twice", async () => {
	const { ops, open } = launcher();
	(await open()).unmount();
	await settled();
	await open();
	expect(held()).toEqual(["Shot.png"]);
	expect(ops("note")).toEqual([]);
});

test("a composer's report after a reset reports nothing and adds nothing", async () => {
	const { ops, open } = launcher();
	const view = await open();
	await act(async () => {
		useNewWorkspaceDraftStore.getState().resetDraft();
		view.unmount();
	});
	await settled();
	expect(ops("note")).toEqual([{ op: "note", used: ["Shot.png"] }]);
	await open();
	expect(held()).toEqual([]);
	expect(ops("note")).toHaveLength(1);
});

test("nothing is attached while the host is cloud", async () => {
	const { ops, open } = launcher();
	await open(CLOUD_HOST_ID);
	expect(ops("shots")).toEqual([]);
	expect(held()).toEqual([]);
});

test("nothing is attached during a send", async () => {
	const { ops, open } = launcher();
	useNewWorkspaceOverlayStore.getState().setSending(true);
	await open();
	useNewWorkspaceOverlayStore.getState().setSending(false);
	expect(ops("route")).toHaveLength(1);
	expect(ops("shots")).toEqual([]);
});

test("outside the overlay nothing is asked", async () => {
	const { asked, open } = launcher();
	await open("there", false);
	expect(asked).toEqual([]);
});

const GUESSED = 900;
const PROMPT = "make the timer ring twice";
const write = (text: string) =>
	useNewWorkspaceDraftStore
		.getState()
		.updateDraft({ promptDraft: [{ type: "text", text }] });
const press = (target: Element, init: KeyboardEventInit = {}) => {
	const event = new KeyboardEvent("keydown", {
		key: "Tab",
		bubbles: true,
		cancelable: true,
		...init,
	});
	act(() => void target.dispatchEvent(event));
	return event.defaultPrevented;
};

async function suggesting() {
	write(PROMPT);
	const at = launcher();
	const view = await at.open();
	await act(() => new Promise((resolve) => setTimeout(resolve, GUESSED)));
	const prompt = view.container.querySelector("[contenteditable=true]");
	if (!prompt) throw new Error("no prompt");
	const chip = () =>
		view.container.querySelector("[data-fleet-launch-project]");
	return { ...at, view, prompt, chip };
}

test("Tab in the prompt switches to the suggested project and asks for its Mac", async () => {
	const { ops, prompt, chip } = await suggesting();
	expect(ops("guess")).toEqual([
		{ op: "guess", prompt: PROMPT, shots: ["Shot.png"] },
	]);
	expect(chip()?.textContent).toBe("⇥Switch to Planner");
	expect(press(document.body)).toBe(false);
	expect(press(prompt, { shiftKey: true })).toBe(false);
	expect(chip()).not.toBeNull();
	expect(press(prompt)).toBe(true);
	await settled();
	expect(chip()).toBeNull();
	expect(ops("route").at(-1)).toEqual({
		op: "route",
		from: "here",
		project: "planner",
	});
	// Tab is the browser's again once nothing is offered.
	expect(press(prompt)).toBe(false);
});

test("a launcher that reads the prompt is asked again once it settles", async () => {
	const { ops, open } = launcher({
		...ANSWERS,
		route: { op: "route", can: ["route", "route-prompt"], mac: null },
	});
	await open();
	expect(ops("route")).toHaveLength(1);
	act(() => write("why is"));
	await settled();
	act(() => write("why is Mac64 slow"));
	await act(() => new Promise((resolve) => setTimeout(resolve, GUESSED)));
	expect(ops("route").slice(1)).toEqual([
		{
			op: "route",
			from: "here",
			project: "project",
			prompt: "why is Mac64 slow",
		},
	]);
});

test("a send right after typing is held until that prompt's route answers", async () => {
	const { ops, open, sends } = launcher({
		...ANSWERS,
		route: { op: "route", can: ["route", "route-prompt"], mac: null },
	});
	await open();
	act(() => write("why is Mac64 slow"));
	let isHeld: boolean | undefined;
	act(() => {
		isHeld = sends.current?.holdSend();
	});
	expect(isHeld).toBe(true);
	expect(sends.current?.heldSend).toBe("waiting");
	await settled();
	expect(ops("route").at(-1)).toMatchObject({ prompt: "why is Mac64 slow" });
	expect(sends.current?.heldSend).toBe("routed");
	expect(sends.current?.holdSend()).toBe(false);
	act(() => write("why is Mac64 so slow"));
	expect(sends.current?.heldSend).toBe("changed");
	act(() => sends.current?.releaseSend());
	expect(sends.current?.heldSend).toBeNull();
});

test("a held send takes no new screenshot, and a file the user adds stops it", async () => {
	const { open, sends } = launcher({
		...ANSWERS,
		route: { op: "route", can: ["route", "route-prompt", "shots"], mac: null },
		shots: { op: "shots", shots: [] },
	});
	await open();
	act(() => write("why is Mac64 slow"));
	act(() => void sends.current?.holdSend());
	await settled();
	expect(sends.current?.heldSend).toBe("routed");
	act(() =>
		useNewWorkspaceDraftStore.getState().updateDraft({
			promptAttachments: [{ id: "new", file: new File(["a"], "a.txt") }],
		}),
	);
	expect(sends.current?.heldSend).toBe("changed");
});

test("Tab stays with an open menu", async () => {
	const { view, prompt, chip } = await suggesting();
	const menu = document.createElement("div");
	menu.setAttribute("role", "listbox");
	view.container.querySelector("[data-fleet-new-workspace]")?.append(menu);
	expect(press(prompt)).toBe(false);
	menu.remove();
	expect(chip()).not.toBeNull();
});

test("a click takes the suggestion, and a project the user picked ends it", async () => {
	const { rules, chip } = await suggesting();
	act(() => (chip() as HTMLElement).click());
	await settled();
	expect(chip()).toBeNull();
	expect(rules.useStore.getState().pickedProject).toBe(true);
});

const LISTS = {
	...ANSWERS,
	route: { op: "route", can: ["route", "guess", "rank"], mac: null },
	rank: { op: "rank", projects: [PROJECTS[1], PROJECTS[0]] },
} satisfies typeof ANSWERS;
/** Each row's text, the letter that stands in for a picture first, with a star on the one picked. */
const rowsOf = (view: { container: HTMLElement }) =>
	[...view.container.querySelectorAll("[data-fleet-listed-project]")].map(
		(row) =>
			`${row.getAttribute("aria-pressed") === "true" ? "*" : ""}${row.textContent}`,
	);
const digit = (target: Element, n: number) =>
	press(target, { key: `${n}`, code: `Digit${n}`, metaKey: true });

test("the projects show once the user types, and ⌘2 picks the second", async () => {
	const { ops, open } = launcher(LISTS);
	const view = await open();
	expect(rowsOf(view)).toEqual([]);
	// Nothing is listed, so ⌘2 is still the app's.
	expect(digit(document.body, 2)).toBe(false);
	act(() => write("ring"));
	await settled();
	expect(ops("rank").at(-1)).toEqual({ op: "rank", prompt: "ring" });
	expect(rowsOf(view)).toEqual(["*PProject⌘1", "PPlanner⌘2"]);
	expect(digit(document.body, 3)).toBe(false);
	expect(digit(document.body, 2)).toBe(true);
	await settled();
	// The rows stay where they were, so ⌘1 goes back.
	expect(rowsOf(view)).toEqual(["PProject⌘1", "*PPlanner⌘2"]);
	expect(ops("route").at(-1)).toMatchObject({ project: "planner" });
	expect(digit(document.body, 1)).toBe(true);
	expect(rowsOf(view)).toEqual(["*PProject⌘1", "PPlanner⌘2"]);
	// A send took its project already, so ⌘2 changes nothing and still isn't the app's.
	act(() => useNewWorkspaceOverlayStore.getState().setSending(true));
	expect(digit(document.body, 2)).toBe(true);
	expect(rowsOf(view)).toEqual(["*PProject⌘1", "PPlanner⌘2"]);
	act(() => useNewWorkspaceOverlayStore.getState().setSending(false));
});

test("opened with no project, a pick doesn't move its row to the top", async () => {
	const { open } = launcher(LISTS, null);
	act(() => write("ring"));
	const view = await open();
	expect(rowsOf(view)).toEqual(["PPlanner⌘1", "PProject⌘2"]);
	expect(digit(document.body, 2)).toBe(true);
	await settled();
	expect(rowsOf(view)).toEqual(["PPlanner⌘1", "*PProject⌘2"]);
});

test("the suggested project is marked on its row, with no chip beside it", async () => {
	write(PROMPT);
	const { open } = launcher(LISTS);
	const view = await open();
	await act(() => new Promise((resolve) => setTimeout(resolve, GUESSED)));
	expect(rowsOf(view)).toEqual(["*PProject⌘1", "PPlannersuggested⇥⌘2"]);
	expect(
		view.container.querySelector("[data-fleet-launch-project]"),
	).toBeNull();
	const prompt = view.container.querySelector("[contenteditable=true]");
	if (!prompt) throw new Error("no prompt");
	expect(press(prompt)).toBe(true);
	expect(rowsOf(view)).toEqual(["PProject⌘1", "*PPlanner⌘2"]);
});

test("↓ and ↑ in the prompt move the pick, around the ends", async () => {
	write(PROMPT);
	const { ops, open } = launcher(LISTS);
	const view = await open();
	const prompt = view.container.querySelector("[contenteditable=true]");
	if (!prompt) throw new Error("no prompt");
	const arrow = (key: string, held = {}) => press(prompt, { key, ...held });
	expect(rowsOf(view)).toEqual(["*PProject⌘1", "PPlanner⌘2"]);
	expect(arrow("ArrowDown", { shiftKey: true })).toBe(false);
	expect(arrow("ArrowDown")).toBe(true);
	expect(rowsOf(view)).toEqual(["PProject⌘1", "*PPlanner⌘2"]);
	expect(arrow("ArrowDown")).toBe(true);
	expect(rowsOf(view)).toEqual(["*PProject⌘1", "PPlanner⌘2"]);
	expect(arrow("ArrowUp")).toBe(true);
	expect(rowsOf(view)).toEqual(["PProject⌘1", "*PPlanner⌘2"]);
	await settled();
	expect(ops("route").at(-1)).toMatchObject({ project: "planner" });
	act(() => write(""));
	expect(arrow("ArrowDown")).toBe(false);
});

test("↓ reaches a suggestion that took the last row, though the first pick ends it", async () => {
	write(PROMPT);
	const others = ["A", "B", "C", "D"].map((name) => ({ id: name, name }));
	const { open } = launcher(
		{ ...LISTS, rank: { op: "rank", projects: others } },
		"project",
		[...PROJECTS, ...others],
	);
	const view = await open();
	await act(() => new Promise((resolve) => setTimeout(resolve, GUESSED)));
	const prompt = view.container.querySelector("[contenteditable=true]");
	if (!prompt) throw new Error("no prompt");
	expect(rowsOf(view).at(-1)).toBe("PPlannersuggested⇥⌘5");
	for (let row = 0; row < 4; row++) press(prompt, { key: "ArrowDown" });
	expect(rowsOf(view).at(-1)).toBe("*PPlanner⌘5");
	// Another prompt's rows come fresh, and stay so when the first words are back.
	press(prompt, { key: "ArrowUp" });
	expect(rowsOf(view).at(-1)).toBe("PPlanner⌘5");
	act(() => write("ring"));
	act(() => write(PROMPT));
	expect(rowsOf(view)).not.toContain("PPlanner⌘5");
});

test("with one project listed the arrows stay the prompt's", async () => {
	write(PROMPT);
	const { open } = launcher(LISTS, "project", PROJECTS.slice(0, 1));
	const view = await open();
	expect(rowsOf(view)).toEqual(["*PProject⌘1"]);
	const prompt = view.container.querySelector("[contenteditable=true]");
	if (!prompt) throw new Error("no prompt");
	expect(press(prompt, { key: "ArrowDown" })).toBe(false);
	expect(press(prompt, { key: "ArrowUp" })).toBe(false);
});
