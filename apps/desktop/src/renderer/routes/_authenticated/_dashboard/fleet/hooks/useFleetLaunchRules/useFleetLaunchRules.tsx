import type { PromptInputHandle } from "@superset/chat-ui/PromptInput";
import { CLOUD_HOST_ID } from "@superset/shared/host-routing";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNewWorkspaceDraftStore } from "renderer/stores/new-workspace-draft";
import { FleetLaunchChips } from "../../components/FleetLaunchChips";
import {
	GUESS_AFTER_MS,
	launchRules,
	type SuggestedProject,
	suggestedProject,
	takesSuggestion,
} from "../../utils/launchRules";
import {
	useFleetOverlay,
	useNewWorkspaceOverlayStore,
} from "../../utils/newWorkspaceOverlay";
import { promptText } from "../../utils/projectMention";

const POLL_MS = 1000;
/** Covers the 5 seconds macOS holds a new screenshot behind its thumbnail. */
const POLL_FOR_MS = 8000;

/** A menu or dialog over the overlay has the focus, which attaching would take. */
function isFocusInLayer() {
	const layer = document.activeElement?.closest(
		"[role=dialog], [role=alertdialog], [data-radix-popper-content-wrapper]",
	);
	return !!layer && !layer.matches("[data-fleet-new-workspace]");
}

/** Whether a key press is the Tab that takes the suggested project. */
function isTake(event: KeyboardEvent) {
	const target = event.target instanceof Element ? event.target : null;
	const caret = document.getSelection()?.anchorNode;
	return takesSuggestion({
		key: event.key,
		modified: event.shiftKey || event.ctrlKey || event.altKey || event.metaKey,
		composing: event.isComposing || event.keyCode === 229,
		inPrompt: !!target?.closest(
			"[data-fleet-new-workspace] [contenteditable=true]",
		),
		menuOpen: !!document.querySelector(
			"[data-fleet-new-workspace] [role=listbox]",
		),
		inList: !!caret?.parentElement?.closest("li"),
	});
}

interface HeldSend {
	opening: number;
	projectId: string | null;
	prompt: string;
	files: readonly File[];
	routed: boolean;
}

const draftFiles = () =>
	useNewWorkspaceDraftStore
		.getState()
		.promptAttachments.map(({ file }) => file);

/**
 * Asks Fleet's launcher where the overlay's session goes, for screenshots just
 * taken, and which project the prompt is about. Call it after `useConsumeHostIntent`, whose save of the opener's
 * host must not count as a pick. Does nothing outside the overlay.
 */
export function useFleetLaunchRules({
	hostId,
	projectId,
	isProjectPending,
	projects,
	onSelectProject,
	rules = launchRules,
}: {
	hostId: string | null;
	projectId: string | null;
	isProjectPending: boolean;
	projects: readonly SuggestedProject[];
	onSelectProject: (projectId: string) => void;
	rules?: typeof launchRules;
}) {
	const inOverlay = useFleetOverlay();
	const composer = useRef<PromptInputHandle>(null);
	const hostRef = useRef(hostId);
	hostRef.current = hostId;

	const opening = rules.useStore((state) => state.opening);
	const route = rules.useStore((state) =>
		state.pickedHost === null ? state.route : null,
	);
	const offersShots = rules.useStore(
		(state) => state.can.includes("shots") && !state.off,
	);

	// biome-ignore lint/correctness/useExhaustiveDependencies: settles once per opening
	useEffect(() => {
		if (!inOverlay) return;
		return rules.settle();
	}, [inOverlay, opening, rules]);

	const prompt = useNewWorkspaceDraftStore((state) =>
		promptText(state.promptDraft).trim(),
	);
	const promptRef = useRef(prompt);
	promptRef.current = prompt;

	const isProjectKnown = projectId !== null || !isProjectPending;
	// biome-ignore lint/correctness/useExhaustiveDependencies: asks again in a new opening
	useEffect(() => {
		if (inOverlay && isProjectKnown)
			void rules.askRoute(projectId, promptRef.current);
	}, [inOverlay, opening, isProjectKnown, projectId, rules]);

	const routesPrompt = rules.useStore(
		(state) => state.can.includes("route-prompt") && !state.off,
	);
	// biome-ignore lint/correctness/useExhaustiveDependencies: asks again in a new opening
	useEffect(() => {
		if (!inOverlay || !isProjectKnown || !routesPrompt) return;
		const timer = setTimeout(
			() => void rules.askRoute(projectId, prompt),
			GUESS_AFTER_MS,
		);
		return () => clearTimeout(timer);
	}, [
		inOverlay,
		opening,
		isProjectKnown,
		projectId,
		routesPrompt,
		prompt,
		rules,
	]);

	// A send right after typing waits for that prompt's route, or it would start on the Mac routed before it.
	const [held, setHeld] = useState<HeldSend | null>(null);
	const wanted = useRef<HeldSend | null>(null);
	const holdSend = useCallback(() => {
		const typed = promptRef.current;
		if (!inOverlay || !rules.routePending(projectId, typed)) return false;
		const send = {
			opening,
			projectId,
			prompt: typed,
			files: draftFiles(),
			routed: false,
		};
		wanted.current = send;
		setHeld(send);
		void rules
			.settleRoute(projectId, typed, () => wanted.current === send)
			.then(() =>
				setHeld((now) => (now === send ? { ...send, routed: true } : now)),
			);
		return true;
	}, [inOverlay, opening, projectId, rules]);
	const releaseSend = useCallback(() => {
		wanted.current = null;
		setHeld(null);
	}, []);
	const hasOtherFiles = useNewWorkspaceDraftStore(
		({ promptAttachments: now }) =>
			!!held &&
			(now.length !== held.files.length ||
				now.some(({ file }, at) => file !== held.files[at])),
	);
	const isHeldHere = inOverlay && held?.opening === opening;
	const heldSend =
		!held || !isHeldHere
			? null
			: held.prompt !== prompt || held.projectId !== projectId || hasOtherFiles
				? "changed"
				: held.routed
					? "routed"
					: "waiting";

	// biome-ignore lint/correctness/useExhaustiveDependencies: polls again in a new opening
	useEffect(() => {
		if (!inOverlay || !offersShots) return;
		const target = () => {
			// A file attached on the cloud uploads to cloud storage at once, and
			// one attached during a send is cleared with the draft but not sent.
			if (hostRef.current === CLOUD_HOST_ID) return null;
			if (useNewWorkspaceOverlayStore.getState().sending || wanted.current)
				return null;
			return isFocusInLayer() ? null : composer.current;
		};
		const poll = () => void rules.askShots(target);
		poll();
		const timer = setInterval(poll, POLL_MS);
		const end = setTimeout(() => clearInterval(timer), POLL_FOR_MS);
		return () => {
			clearInterval(timer);
			clearTimeout(end);
		};
	}, [inOverlay, opening, offersShots, rules]);

	const offersGuess = rules.useStore(
		(state) => state.can.includes("guess") && !state.off,
	);
	// biome-ignore lint/correctness/useExhaustiveDependencies: asks again in a new opening
	useEffect(() => {
		if (!inOverlay || !offersGuess) return;
		const timer = setTimeout(() => void rules.askGuess(prompt), GUESS_AFTER_MS);
		return () => clearTimeout(timer);
	}, [inOverlay, opening, offersGuess, prompt, rules]);

	const guess = rules.useStore((state) =>
		state.pickedProject ? null : state.guess,
	);
	const sending = useNewWorkspaceOverlayStore((state) => state.sending);
	const suggested =
		inOverlay && !sending && hostId !== CLOUD_HOST_ID
			? suggestedProject(guess, projectId, projects)
			: null;
	const suggestedId = suggested?.id ?? null;
	const select = useRef(onSelectProject);
	select.current = onSelectProject;
	useEffect(() => {
		if (suggestedId === null) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (!isTake(event)) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			select.current(suggestedId);
		};
		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, [suggestedId]);

	const moved =
		inOverlay && route && route.hostId === hostId && route.hostId !== route.from
			? route
			: null;
	return {
		composer,
		holdSend,
		heldSend,
		releaseSend,
		chips: (
			<FleetLaunchChips
				mac={moved}
				project={suggested}
				onSelectProject={onSelectProject}
			/>
		),
	};
}
