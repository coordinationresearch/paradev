import type { PromptInputHandle } from "@superset/chat-ui/PromptInput";
import { CLOUD_HOST_ID } from "@superset/shared/host-routing";
import type {
	FleetLaunchMac,
	FleetLaunchReply,
	FleetLaunchRequest,
} from "main/lib/fleet-launch";
import { electronTrpcClient } from "renderer/lib/trpc-client";
import { useNewWorkspaceDraftStore } from "renderer/stores/new-workspace-draft";
import { create } from "zustand";
import {
	isGuessable,
	MAX_GUESSES,
	type SuggestedProject,
	sureProject,
} from "./suggestion";

/** The launcher offers a screenshot for three minutes, so only the newest names can come back. */
const SKIP_NAMES = 100;
/**
 * A composer that mounts on a kept draft reports no files, then the draft's
 * own a moment later. A file has left only if it is still gone after this.
 */
const LEFT_AFTER_MS = 250;

interface LaunchState {
	/** Counts openings, so a reply to an earlier one is dropped. */
	opening: number;
	/** The host the opener asked for. Null is the launcher's own Mac. */
	from: string | null;
	/** The overlay is up and the opener's host is saved, so a pick from here on is made by hand. */
	settled: boolean;
	/** The launcher answered a route in this opening. */
	answered: boolean;
	/** A call failed, so this opening makes no more. */
	off: boolean;
	/** The ops the launcher answers. */
	can: readonly string[];
	route: FleetLaunchMac | null;
	pickedHost: string | null;
	pickedProject: boolean;
	/** The project the launcher is sure the prompt is about. */
	guess: SuggestedProject | null;
}

const CLOSED: LaunchState = {
	opening: 0,
	from: null,
	settled: false,
	answered: false,
	off: false,
	can: [],
	route: null,
	pickedHost: null,
	pickedProject: false,
	guess: null,
};

/** The host a session starts on: a hand pick, then the cloud, then the launcher's Mac, then upstream's. */
export function launchHost(
	{
		from,
		pickedHost,
		route,
	}: Pick<LaunchState, "from" | "pickedHost" | "route">,
	upstream: string | null,
	isOnline: (hostId: string) => boolean,
): string | null {
	if (pickedHost !== null) return pickedHost;
	if (from === CLOUD_HOST_ID) return CLOUD_HOST_ID;
	if (route && isOnline(route.hostId)) return route.hostId;
	return upstream;
}

type Ask = (request: FleetLaunchRequest) => Promise<FleetLaunchReply | null>;

/**
 * What the New Workspace overlay asks Fleet's launcher, and what it knows in
 * this opening. A launcher that is missing, slow or refuses leaves the overlay
 * as upstream has it.
 */
export function createLaunchRules({
	ask,
	leftAfterMs = LEFT_AFTER_MS,
}: {
	ask: Ask;
	leftAfterMs?: number;
}) {
	const useStore = create<LaunchState>(() => CLOSED);
	const { getState: get, setState: set } = useStore;

	/** The project of the opening's last route, undefined before the first. */
	let askedProject: string | null | undefined;
	let routes = 0;
	let shotsInFlight = false;
	/** This opening's guesses by prompt, so going back to an earlier one asks nothing. */
	let guesses = new Map<string, Promise<SuggestedProject | null>>();
	let newestGuess: Promise<SuggestedProject | null> | null = null;

	/** Each screenshot attached in this run of the app, by the name macOS gave it. */
	const seen = new Set<string>();
	const attached = new Map<File, { name: string; inDraft: boolean }>();
	/** Names that left the draft and the launcher hasn't been told. */
	const used = new Set<string>();
	let stopWatching = () => {};
	let leaving: ReturnType<typeof setTimeout> | undefined;

	const mayAsk = (op: string) => get().can.includes(op) && !get().off;

	async function call(request: FleetLaunchRequest) {
		const { opening } = get();
		const reply = await ask(request).catch(() => null);
		if (!reply && get().opening === opening) set({ off: true });
		return reply;
	}

	function reportUsed() {
		if (used.size === 0 || !mayAsk("note")) return;
		const names = [...used];
		used.clear();
		void call({ op: "note", used: names });
	}

	const draftFiles = () =>
		new Set(
			useNewWorkspaceDraftStore
				.getState()
				.promptAttachments.map(({ file }) => file),
		);

	function reportLeft() {
		leaving = undefined;
		const files = draftFiles();
		for (const [file, { name, inDraft }] of attached) {
			if (!inDraft || files.has(file)) continue;
			attached.delete(file);
			used.add(name);
		}
		if (attached.size === 0) stopWatching();
		reportUsed();
	}

	function watchDraft() {
		const files = draftFiles();
		for (const [file, entry] of attached) {
			if (files.has(file)) entry.inDraft = true;
			else if (entry.inDraft && !leaving)
				leaving = setTimeout(reportLeft, leftAfterMs);
		}
	}

	return {
		useStore,

		open(from: string | null) {
			askedProject = undefined;
			routes += 1;
			guesses = new Map();
			newestGuess = null;
			set({ ...CLOSED, opening: get().opening + 1, from });
		},

		/** Run by the overlay after it saves the opener's host. Returns the undo. */
		settle() {
			set({ settled: true });
			return () => set({ settled: false });
		},

		/**
		 * Notes a Mac or the cloud picked by hand. True when the pick is only for
		 * this opening: the next one asks the launcher again.
		 */
		pickHost(hostId: string | null): boolean {
			const { settled, answered } = get();
			if (!settled || hostId === null) return false;
			set({ pickedHost: hostId });
			return answered;
		},

		pickProject() {
			if (get().settled) set({ pickedProject: true });
		},

		async askRoute(project: string | null) {
			const { off, pickedHost, from } = get();
			if (off || pickedHost !== null || from === CLOUD_HOST_ID) return;
			if (project === askedProject) return;
			askedProject = project;
			routes += 1;
			const asked = routes;
			const reply = await ask({ op: "route", from, project }).catch(() => null);
			if (asked !== routes) return;
			if (reply?.op !== "route") {
				set({ off: true, answered: false, route: null });
				return;
			}
			set({ answered: true, can: reply.can, route: reply.mac });
			reportUsed();
		},

		/** Attaches the screenshots not attached yet. `composer` is null while they can't go in. */
		async askShots(composer: () => PromptInputHandle | null) {
			if (shotsInFlight || !mayAsk("shots") || !composer()) return;
			const { opening } = get();
			shotsInFlight = true;
			const reply = await call({
				op: "shots",
				skip: [...seen].slice(-SKIP_NAMES),
			});
			shotsInFlight = false;
			if (reply?.op !== "shots" || get().opening !== opening) return;
			const shots = reply.shots.filter(({ name }) => !seen.has(name));
			const into = composer();
			if (!into || shots.length === 0) return;
			const files = shots.map(({ name, type, data }) => {
				const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
				const file = new File([bytes], name, { type });
				seen.add(name);
				attached.set(file, { name, inDraft: false });
				return file;
			});
			stopWatching();
			stopWatching = useNewWorkspaceDraftStore.subscribe(watchDraft);
			// `addFiles` would move the caret to the end of what is being typed.
			into.restoreDraft({
				segments: [],
				attachments: files.map((file) => ({ id: crypto.randomUUID(), file })),
			});
		},

		/**
		 * Asks which project the prompt is about. Only the newest prompt's answer
		 * counts. A prompt too short to tell, or no answer, is no suggestion.
		 */
		async askGuess(prompt: string) {
			if (!isGuessable(prompt)) {
				newestGuess = null;
				if (get().guess) set({ guess: null });
				return;
			}
			if (!mayAsk("guess") || get().pickedProject) return;
			let guess = guesses.get(prompt);
			if (!guess) {
				if (guesses.size >= MAX_GUESSES) return;
				const shots = [...attached.values()].map(({ name }) => name);
				guess = ask({ op: "guess", prompt, shots }).then(
					(reply) => (reply?.op === "guess" ? sureProject(reply) : null),
					() => null,
				);
				guesses.set(prompt, guess);
			}
			newestGuess = guess;
			const project = await guess;
			if (newestGuess === guess) set({ guess: project });
		},

		/** Tells the launcher of sessions started on its own Mac; null when there is nothing to tell. */
		placedNote(hostId: string, machineId: string | null) {
			if (hostId !== machineId || !get().answered || !mayAsk("note"))
				return null;
			return (workspace: string) => {
				void call({ op: "note", placed: { hostId, workspace } });
			};
		},
	};
}

export type LaunchRules = ReturnType<typeof createLaunchRules>;

export const launchRules = createLaunchRules({
	ask: (request) => electronTrpcClient.window.askFleetLaunch.mutate(request),
});

export const fleetPickedHost = launchRules.pickHost;
export const fleetPickedProject = launchRules.pickProject;
