import type { PromptInputHandle } from "@superset/chat-ui/PromptInput";
import { CLOUD_HOST_ID } from "@superset/shared/host-routing";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNewWorkspaceDraftStore } from "renderer/stores/new-workspace-draft";
import { FleetProjectChip } from "../../components/FleetProjectChip";
import {
	FleetProjectList,
	type ListedProject,
} from "../../components/FleetProjectList";
import { isCaretAtEdge } from "../../utils/caretEdge";
import {
	arrowStep,
	GUESS_AFTER_MS,
	launchRules,
	listedProjects,
	listedRow,
	steppedRow,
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

const PROMPT = "[data-fleet-new-workspace] [contenteditable=true]";

function promptAt(event: KeyboardEvent) {
	return event.target instanceof Element ? event.target.closest(PROMPT) : null;
}

function promptPress(event: KeyboardEvent) {
	return {
		key: event.key,
		modified: event.shiftKey || event.ctrlKey || event.altKey || event.metaKey,
		composing: event.isComposing || event.keyCode === 229,
		inPrompt: !!promptAt(event),
		menuOpen: !!document.querySelector(
			"[data-fleet-new-workspace] [role=listbox]",
		),
	};
}

/** Whether a key press is the Tab that takes the suggested project. */
function isTake(event: KeyboardEvent) {
	const caret = document.getSelection()?.anchorNode;
	return takesSuggestion({
		...promptPress(event),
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
	projects: readonly ListedProject[];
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

	const offersRank = rules.useStore(
		(state) => state.can.includes("rank") && !state.off,
	);
	// biome-ignore lint/correctness/useExhaustiveDependencies: asks again in a new opening
	useEffect(() => {
		if (inOverlay && offersRank) void rules.askRank(prompt);
	}, [inOverlay, opening, offersRank, prompt, rules]);
	const ranked = rules.useStore((state) => state.ranked);
	const openedFrom = useNewWorkspaceOverlayStore(
		(state) => state.intent?.projectId ?? null,
	);
	// The project it opened on, or none, stays first while others are picked.
	const [first, setFirst] = useState({
		opening,
		projectId,
		isKnown: isProjectKnown,
	});
	if (first.opening !== opening || (!first.isKnown && isProjectKnown))
		setFirst({ opening, projectId, isKnown: isProjectKnown });
	// A pick ends the suggestion, whose row would then change under the arrows.
	const [kept, setKept] = useState<{
		opening: number;
		prompt: string;
		known: string;
		ids: string[];
	} | null>(null);
	const known = projects.map(({ id }) => id).join();
	const knownRef = useRef(known);
	knownRef.current = known;
	const isKept =
		kept?.opening === opening &&
		kept.prompt === prompt &&
		kept.known === known &&
		(projectId === null || kept.ids.includes(projectId));
	if (kept && !isKept) setKept(null);
	const isListed =
		inOverlay && prompt && ranked.length > 0 && hostId !== CLOUD_HOST_ID;
	const listed = !isListed
		? []
		: kept && isKept
			? kept.ids.flatMap((id) => projects.find((one) => one.id === id) ?? [])
			: listedProjects({
					viewedId: openedFrom ?? first.projectId,
					selectedId: projectId,
					suggestedId,
					ranked,
					projects,
				});
	const rows = useRef(listed);
	rows.current = listed;
	const selectedRef = useRef(projectId);
	selectedRef.current = projectId;
	const pickListed = useCallback(
		(id: string) => {
			// A send already took its project.
			if (useNewWorkspaceOverlayStore.getState().sending) return;
			const ids = rows.current.map((row) => row.id);
			setKept({
				opening,
				prompt: promptRef.current,
				known: knownRef.current,
				ids,
			});
			select.current(id);
		},
		[opening],
	);
	useEffect(() => {
		if (!inOverlay) return;
		const onKeyDown = (event: KeyboardEvent) => {
			const row = listedRow(event);
			const picked = row === null ? null : rows.current[row];
			if (!picked || isFocusInLayer()) return;
			// The app's own ⌘1 to ⌘5 would leave for another workspace.
			event.preventDefault();
			event.stopImmediatePropagation();
			if (!event.repeat) pickListed(picked.id);
		};
		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, [inOverlay, pickListed]);

	useEffect(() => {
		if (!inOverlay) return;
		// Where the caret was at the last arrow the list took, which keeps the arrows until the user does something else.
		let left: { node: Node | null; offset: number } | null = null;
		const onKeyDown = (event: KeyboardEvent) => {
			const was = left;
			left = null;
			const step = arrowStep(promptPress(event));
			const editor = promptAt(event);
			const count = rows.current.length;
			const caret = document.getSelection();
			if (step === null || !editor || count === 0) return;
			if (caret?.type === "Range") return;
			const node = caret?.focusNode ?? null;
			const offset = caret?.focusOffset ?? 0;
			const isWalking = was?.node === node && was.offset === offset;
			if (!isWalking && !isCaretAtEdge(editor, step)) return;
			const from = rows.current.findIndex(
				({ id }) => id === selectedRef.current,
			);
			const picked = rows.current[steppedRow(from, step, count)];
			if (!picked || picked.id === selectedRef.current) return;
			left = { node, offset };
			event.preventDefault();
			event.stopImmediatePropagation();
			pickListed(picked.id);
		};
		const onPointerDown = () => {
			left = null;
		};
		window.addEventListener("keydown", onKeyDown, true);
		window.addEventListener("pointerdown", onPointerDown, true);
		return () => {
			window.removeEventListener("keydown", onKeyDown, true);
			window.removeEventListener("pointerdown", onPointerDown, true);
		};
	}, [inOverlay, pickListed]);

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
		/** The launcher's Mac, when it isn't the one the session was opened from. */
		moved,
		chip: suggested && listed.length === 0 && (
			<FleetProjectChip project={suggested} onSelectProject={onSelectProject} />
		),
		list: (
			<FleetProjectList
				projects={listed}
				selectedId={projectId}
				viewedId={openedFrom}
				suggestedId={suggestedId}
				onSelectProject={pickListed}
			/>
		),
	};
}
