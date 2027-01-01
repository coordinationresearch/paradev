import { afterEach, beforeEach, expect, test } from "bun:test";
import type {
	ComposerDraft,
	PromptInputHandle,
} from "@superset/chat-ui/PromptInput";
import { CLOUD_HOST_ID } from "@superset/shared/host-routing";
import type {
	FleetLaunchReply,
	FleetLaunchRequest,
} from "main/lib/fleet-launch";
import { useNewWorkspaceDraftStore } from "renderer/stores/new-workspace-draft";
import { createLaunchRules, launchHost } from "./launchRules";

const HERE = "here";
const THERE = "there";
const LEFT_AFTER_MS = 5;
const online = () => true;
const MOVED = {
	hostId: THERE,
	label: "There",
	from: HERE,
	fromLabel: "Here",
	why: "over-cap",
};
const ROUTE: Extract<FleetLaunchReply, { op: "route" }> = {
	op: "route",
	can: ["route", "shots", "note"],
	mac: MOVED,
};
const shots = (...names: string[]): FleetLaunchReply => ({
	op: "shots",
	shots: names.map((name) => ({
		name,
		app: null,
		bundleId: null,
		type: "image/png",
		data: btoa(name),
	})),
});

type Answers = Partial<Record<FleetLaunchRequest["op"], unknown>>;

/** Rules whose launcher answers each op with `answers`, and nothing with null. */
function rulesWith(answers: Answers = {}) {
	const asked: FleetLaunchRequest[] = [];
	const all: Answers = {
		route: ROUTE,
		shots: shots(),
		note: { op: "note", placed: true },
		...answers,
	};
	const rules = createLaunchRules({
		ask: async (request) => {
			asked.push(request);
			return (await all[request.op]) as FleetLaunchReply | null;
		},
		leftAfterMs: LEFT_AFTER_MS,
	});
	const notes = () =>
		asked.flatMap((request) => (request.op === "note" ? [request] : []));
	const host = (upstream: string | null = "saved", isOnline = online) =>
		launchHost(rules.useStore.getState(), upstream, isOnline);
	return { rules, asked, answers: all, notes, host };
}

/** A composer that puts what it is given straight into the draft. */
const composer = {
	restoreDraft: ({ attachments }: ComposerDraft) => {
		const { promptAttachments, updateDraft } =
			useNewWorkspaceDraftStore.getState();
		updateDraft({ promptAttachments: [...promptAttachments, ...attachments] });
	},
} as PromptInputHandle;

const draftFiles = () =>
	useNewWorkspaceDraftStore
		.getState()
		.promptAttachments.map(({ file }) => file.name);
const passed = (ms = LEFT_AFTER_MS * 4) =>
	new Promise((resolve) => setTimeout(resolve, ms));

beforeEach(() => useNewWorkspaceDraftStore.getState().resetDraft());
afterEach(() => passed());

test("a hand pick beats the route", async () => {
	const { rules, asked, host } = rulesWith();
	rules.open(HERE);
	rules.settle();
	await rules.askRoute("project");
	expect(host()).toBe(THERE);
	rules.pickHost("picked");
	expect(host()).toBe("picked");
	await rules.askRoute("another project");
	expect(asked).toHaveLength(1);
});

test("an opening that asked for cloud stays on cloud", async () => {
	const { rules, asked, host } = rulesWith();
	rules.open(CLOUD_HOST_ID);
	await rules.askRoute("project");
	expect(host()).toBe(CLOUD_HOST_ID);
	expect(asked).toEqual([]);
});

test("the route beats the saved pick", async () => {
	const { rules, asked, host } = rulesWith();
	rules.open(null);
	await rules.askRoute(null);
	expect(asked).toEqual([{ op: "route", from: null, project: null }]);
	expect(host("saved")).toBe(THERE);
});

test("a routed Mac the app doesn't list, or lists as offline, is ignored", async () => {
	const { rules, host } = rulesWith();
	rules.open(HERE);
	await rules.askRoute("project");
	expect(host("saved", () => false)).toBe("saved");
});

test("with no answer the host is upstream's", async () => {
	for (const route of [null, { ...ROUTE, mac: null }]) {
		const { rules, host } = rulesWith({ route });
		rules.open(HERE);
		expect(host()).toBe("saved");
		await rules.askRoute("project");
		expect(host()).toBe("saved");
	}
});

test("a hand pick isn't saved while the launcher answers, and is when it doesn't", async () => {
	const { rules } = rulesWith();
	rules.open(HERE);
	rules.settle();
	expect(rules.pickHost("picked")).toBe(false);
	rules.open(HERE);
	rules.settle();
	await rules.askRoute("project");
	expect(rules.pickHost("picked")).toBe(true);
});

test("a host saved before the overlay settles, or after it closes, isn't a hand pick", async () => {
	const { rules, host } = rulesWith();
	rules.open(HERE);
	await rules.askRoute("project");
	expect(rules.pickHost(HERE)).toBe(false);
	const unsettle = rules.settle();
	unsettle();
	expect(rules.pickHost(HERE)).toBe(false);
	expect(host()).toBe(THERE);
});

test("a new opening forgets the last one's pick and route", async () => {
	const { rules, host } = rulesWith();
	rules.open(HERE);
	rules.settle();
	await rules.askRoute("project");
	rules.pickHost("picked");
	rules.open(HERE);
	expect(host()).toBe("saved");
	await rules.askRoute("project");
	expect(host()).toBe(THERE);
});

test("a reply to an earlier opening or project is dropped", async () => {
	const late = Promise.withResolvers<FleetLaunchReply | null>();
	const { rules, answers, host } = rulesWith({ route: late.promise });
	rules.open(HERE);
	const first = rules.askRoute("project");
	answers.route = ROUTE;
	await rules.askRoute("another project");
	late.resolve(null);
	await first;
	expect(host()).toBe(THERE);

	const stale = Promise.withResolvers<FleetLaunchReply | null>();
	answers.route = stale.promise;
	rules.open(HERE);
	const before = rules.askRoute("project");
	rules.open(HERE);
	stale.resolve(ROUTE);
	await before;
	expect(host()).toBe("saved");
	expect(rules.useStore.getState().off).toBe(false);
});

test("the same project is asked about once", async () => {
	const { rules, asked } = rulesWith();
	rules.open(HERE);
	await Promise.all([rules.askRoute("project"), rules.askRoute("project")]);
	expect(asked).toHaveLength(1);
});

test("a prompt that names the user's Mac moves the session, and a new load reading alone doesn't", async () => {
	const can = [...ROUTE.can, "route-prompt"];
	const { rules, asked, answers, host } = rulesWith({
		route: { ...ROUTE, can, named: false },
	});
	rules.open(HERE);
	await rules.askRoute("project", "fix the sidebar");
	expect(asked).toEqual([{ op: "route", from: HERE, project: "project" }]);

	const mac = (hostId: string) => ROUTE.mac && { ...ROUTE.mac, hostId };
	answers.route = { ...ROUTE, can, mac: mac("less busy"), named: false };
	await rules.askRoute("project", "fix the sidebar");
	expect(asked.at(-1)).toEqual({
		op: "route",
		from: HERE,
		project: "project",
		prompt: "fix the sidebar",
	});
	expect(host()).toBe(THERE);

	answers.route = { ...ROUTE, can, mac: mac("the user's"), named: true };
	await rules.askRoute("project", "why is Mac64 slow");
	expect(host()).toBe("the user's");
	await rules.askRoute("project", "why is Mac64 slow");
	expect(asked).toHaveLength(3);

	answers.route = null;
	await rules.askRoute("project", "why is Mac64 so slow");
	expect(host()).toBe("the user's");
});

test("a send waits for the route of the prompt it sends", async () => {
	const can = [...ROUTE.can, "route-prompt"];
	const mac = (hostId: string) => ROUTE.mac && { ...ROUTE.mac, hostId };
	const { rules, asked, answers, host } = rulesWith({
		route: passed(20).then(() => ({ ...ROUTE, can, named: false })),
	});
	rules.open(HERE);
	void rules.askRoute("project", "");
	// Sent before the opening's first answer, which says the launcher reads prompts.
	expect(rules.routePending("project", "why is Mac64 slow")).toBe(true);
	const settled = rules.settleRoute("project", "why is Mac64 slow");
	answers.route = { ...ROUTE, can, mac: mac("the user's"), named: true };
	await settled;
	expect(asked).toHaveLength(2);
	expect(host()).toBe("the user's");
	expect(rules.routePending("project", "why is Mac64 slow")).toBe(false);
	expect(rules.routePending("project", "fix the sidebar")).toBe(true);

	answers.route = null;
	await rules.settleRoute("project", "fix the sidebar");
	expect(rules.routePending("project", "fix the sidebar")).toBe(false);
	rules.open(HERE);
	rules.settle();
	rules.pickHost(THERE);
	expect(rules.routePending("project", "why is Mac64 slow")).toBe(false);
});

test("a prompt whose check fails leaves the Mac picked for earlier words", async () => {
	const can = [...ROUTE.can, "route-prompt"];
	const { rules, answers, host } = rulesWith({
		route: { ...ROUTE, can, named: false },
	});
	rules.open(HERE);
	await rules.askRoute("project");
	expect(host()).toBe(THERE);
	answers.route = null;
	await rules.settleRoute("project", "why is Mac64 slow");
	expect(host()).toBe("saved");
});

test("a dropped send stops asking, so it can't take the next project's route", async () => {
	const can = [...ROUTE.can, "route-prompt"];
	const { rules, asked } = rulesWith({
		route: passed(20).then(() => ({ ...ROUTE, can, named: false })),
	});
	rules.open(HERE);
	let isWanted = true;
	const settled = rules.settleRoute(
		"project",
		"why is Mac64 slow",
		() => isWanted,
	);
	isWanted = false;
	await rules.askRoute("other", "why is Mac64 slow");
	await settled;
	expect(asked.at(-1)).toMatchObject({ project: "other" });
	expect(asked).toHaveLength(2);
});

test("a launcher that doesn't read prompts holds no send after its answer", async () => {
	const { rules, asked } = rulesWith();
	rules.open(HERE);
	await rules.settleRoute("project", "why is Mac64 slow");
	expect(asked).toHaveLength(1);
	expect(rules.routePending("project", "another prompt")).toBe(false);
});

test("a failed call asks nothing more in that opening", async () => {
	const { rules, asked, answers, host } = rulesWith({ shots: null });
	rules.open(HERE);
	await rules.askRoute("project");
	await rules.askShots(() => composer);
	await rules.askShots(() => composer);
	await rules.askRoute("another project");
	expect(rules.placedNote(HERE, HERE)).toBeNull();
	expect(asked.map(({ op }) => op)).toEqual(["route", "shots"]);
	// The Mac it already chose stays.
	expect(host()).toBe(THERE);

	answers.route = null;
	rules.open(HERE);
	await rules.askRoute("project");
	await rules.askShots(() => composer);
	expect(asked).toHaveLength(3);
});

test("an op the launcher doesn't list is never sent", async () => {
	const { rules, asked } = rulesWith({ route: { ...ROUTE, can: ["route"] } });
	rules.open(HERE);
	await rules.askRoute("project");
	await rules.askShots(() => composer);
	expect(rules.placedNote(HERE, HERE)).toBeNull();
	expect(asked).toHaveLength(1);
});

test("a screenshot name is attached once in an app run", async () => {
	const { rules, asked } = rulesWith({ shots: shots("a.png", "b.png") });
	for (let opening = 0; opening < 2; opening += 1) {
		rules.open(HERE);
		await rules.askRoute("project");
		await rules.askShots(() => composer);
	}
	expect(draftFiles()).toEqual(["a.png", "b.png"]);
	expect(asked.at(-1)).toEqual({ op: "shots", skip: ["a.png", "b.png"] });
	const [file] = useNewWorkspaceDraftStore.getState().promptAttachments;
	expect(await file?.file.text()).toBe("a.png");
});

test("screenshots that arrive for an earlier opening wait for the next poll", async () => {
	const late = Promise.withResolvers<FleetLaunchReply | null>();
	const { rules, answers } = rulesWith({ shots: late.promise });
	rules.open(HERE);
	await rules.askRoute("project");
	const first = rules.askShots(() => composer);
	rules.open(HERE);
	late.resolve(shots("a.png"));
	await first;
	expect(draftFiles()).toEqual([]);
	answers.shots = shots("a.png");
	await rules.askRoute("project");
	await rules.askShots(() => composer);
	expect(draftFiles()).toEqual(["a.png"]);
});

test("a file that leaves the draft is reported used once", async () => {
	const { rules, notes } = rulesWith({ shots: shots("a.png", "b.png") });
	rules.open(HERE);
	await rules.askRoute("project");
	await rules.askShots(() => composer);
	const { updateDraft, promptAttachments, resetDraft } =
		useNewWorkspaceDraftStore.getState();
	updateDraft({ promptAttachments: promptAttachments.slice(1) });
	await passed();
	expect(notes()).toEqual([{ op: "note", used: ["a.png"] }]);
	resetDraft();
	await passed();
	updateDraft({ promptDraft: [{ type: "text", text: "Next" }] });
	await passed();
	expect(notes().map(({ used }) => used)).toEqual([["a.png"], ["b.png"]]);
});

test("a file that is back at once has not left", async () => {
	const { rules, notes } = rulesWith({ shots: shots("a.png") });
	rules.open(HERE);
	await rules.askRoute("project");
	await rules.askShots(() => composer);
	const { updateDraft, promptAttachments } =
		useNewWorkspaceDraftStore.getState();
	updateDraft({ promptAttachments: [] });
	updateDraft({ promptAttachments });
	await passed();
	expect(notes()).toEqual([]);
});

test("a file that left after a failed call is reported in the next opening", async () => {
	const { rules, answers, notes } = rulesWith({ shots: shots("a.png") });
	rules.open(HERE);
	await rules.askRoute("project");
	await rules.askShots(() => composer);
	answers.shots = null;
	await rules.askShots(() => composer);
	useNewWorkspaceDraftStore.getState().resetDraft();
	await passed();
	expect(notes()).toEqual([]);
	rules.open(HERE);
	await rules.askRoute("project");
	expect(notes()).toEqual([{ op: "note", used: ["a.png"] }]);
});

test("a create on another Mac, or with no route reply, sends no placed note", async () => {
	const { rules, notes } = rulesWith();
	rules.open(HERE);
	expect(rules.placedNote(HERE, HERE)).toBeNull();
	await rules.askRoute("project");
	expect(rules.placedNote(THERE, HERE)).toBeNull();
	const note = rules.placedNote(HERE, HERE);
	note?.("workspace");
	// The create can settle on another id after the next opening.
	rules.open(HERE);
	note?.("canonical");
	expect(notes().map(({ placed }) => placed)).toEqual([
		{ hostId: HERE, workspace: "workspace" },
		{ hostId: HERE, workspace: "canonical" },
	]);
});

const GUESSES: FleetLaunchReply = {
	op: "route",
	can: ["route", "shots", "note", "guess"],
	mac: null,
};
const PLANNER = { id: "planner", name: "Planner" };
const sure = (project: typeof PLANNER | null): FleetLaunchReply => ({
	op: "guess",
	project,
	sure: true,
	source: "model",
});

async function guessing(answers: Answers = {}) {
	const at = rulesWith({ route: GUESSES, guess: sure(PLANNER), ...answers });
	at.rules.open(HERE);
	at.rules.settle();
	await at.rules.askRoute("project");
	const prompts = () =>
		at.asked.flatMap((request) =>
			request.op === "guess" ? [request.prompt] : [],
		);
	const guess = () => at.rules.useStore.getState().guess;
	return { ...at, prompts, guess };
}

test("the same prompt is asked once, and going back to it brings its answer back", async () => {
	const { rules, answers, prompts, guess } = await guessing();
	await rules.askGuess("make it ring twice");
	expect(guess()).toEqual(PLANNER);
	answers.guess = sure(null);
	await rules.askGuess("make it ring twice please");
	expect(guess()).toBeNull();
	await rules.askGuess("make it ring twice");
	expect(guess()).toEqual(PLANNER);
	expect(prompts()).toEqual([
		"make it ring twice",
		"make it ring twice please",
	]);
});

test("a prompt cut under three words asks nothing and drops the suggestion", async () => {
	const { rules, prompts, guess } = await guessing();
	await rules.askGuess("make it ring");
	await rules.askGuess("make it");
	expect(guess()).toBeNull();
	expect(prompts()).toEqual(["make it ring"]);
});

test("the seventh prompt of an opening asks nothing, and the next opening may ask again", async () => {
	const { rules, prompts } = await guessing();
	for (let n = 1; n <= 7; n++) await rules.askGuess(`make it ring ${n}`);
	expect(prompts()).toHaveLength(6);
	rules.open(HERE);
	await rules.askRoute("project");
	await rules.askGuess("make it ring 7");
	expect(prompts()).toHaveLength(7);
});

test("a reply for an older prompt, or an earlier opening, is dropped", async () => {
	let answer = (_: FleetLaunchReply) => {};
	const slow = new Promise((resolve) => {
		answer = resolve;
	});
	const { rules, answers, guess } = await guessing({ guess: slow });
	const older = rules.askGuess("make it ring once");
	answers.guess = sure(null);
	await rules.askGuess("what is the weather");
	answers.guess = slow;
	const closed = rules.askGuess("make it ring again");
	rules.open(HERE);
	answer(sure(PLANNER));
	await Promise.all([older, closed]);
	expect(guess()).toBeNull();
});

test("a project the user picked, or a launcher that doesn't guess, asks nothing", async () => {
	const { rules, prompts } = await guessing();
	rules.pickProject();
	await rules.askGuess("make it ring twice");
	expect(prompts()).toEqual([]);
	const older = await guessing({ route: ROUTE });
	await older.rules.askGuess("make it ring twice");
	expect(older.prompts()).toEqual([]);
});

test("a guess that fails leaves the rest of the rules working", async () => {
	const { rules, asked, guess } = await guessing({ guess: null });
	await rules.askGuess("make it ring twice");
	expect(guess()).toBeNull();
	await rules.askShots(() => composer);
	expect(asked.at(-1)?.op).toBe("shots");
});

test("the list keeps the last projects until the newest prompt's come", async () => {
	let answer = (_: unknown) => {};
	const slow = new Promise((resolve) => {
		answer = resolve;
	});
	const ranking = (...projects: unknown[]) => ({ op: "rank", projects });
	const site = { id: "site", name: "Site" };
	const { rules, answers } = rulesWith({
		route: { op: "route", can: ["route", "rank"], mac: null },
		rank: ranking(PLANNER),
	});
	const ranked = () => rules.useStore.getState().ranked;
	rules.open(HERE);
	await rules.askRank("ring");
	expect(ranked()).toEqual([]);
	await rules.askRoute("project");
	await rules.askRank("ring");
	expect(ranked()).toEqual([PLANNER]);
	answers.rank = slow;
	const older = rules.askRank("ring tw");
	expect(ranked()).toEqual([PLANNER]);
	answers.rank = ranking(site);
	await rules.askRank("ring twice");
	answer(ranking(PLANNER));
	await older;
	expect(ranked()).toEqual([site]);
	answers.rank = Promise.reject(new Error("timed out"));
	await rules.askRank("ring twice please");
	expect(ranked()).toEqual([site]);
	expect(rules.useStore.getState().off).toBe(false);
	rules.open(HERE);
	expect(ranked()).toEqual([]);
});
