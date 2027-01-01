import { useIsTabVisible } from "@superset/panes";
import { useCallback, useEffect, useRef, useState } from "react";
import { useHotkey } from "renderer/hotkeys";
import { fleetPageClient } from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetPageClient";
import {
	type FleetPageChoice,
	type FleetPageClient,
	FleetPageSession,
	fleetPageSessions,
	followsNewest,
	newerRevision,
	pagesOnTheWay,
	waitOf,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetPageSession";
import { noteTouched } from "renderer/routes/_authenticated/_dashboard/fleet/utils/pageTouches";
import { seenPages } from "renderer/routes/_authenticated/_dashboard/fleet/utils/seenPages";
import {
	FLEET_PAGE_CHANNEL,
	type FleetPageRequest,
} from "shared/types/fleet-pages";
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import type { FleetPagePaneData } from "../../../../types";
import { FleetPageChoices } from "./components/FleetPageChoices";
import { FleetPageFrame } from "./components/FleetPageFrame";
import { FleetPageView } from "./components/FleetPageView";
import { usePageChoices } from "./hooks/usePageChoices";
import { useShownTiming } from "./hooks/useShownTiming";
import { type FleetPageChoicesClient, NO_CHOICES } from "./utils/pageChoices";

const REFRESH_MS = 15_000;
/** While one process answers every look. */
const FAST_REFRESH_MS = 3_000;
/** A page can take the keyboard as the user types elsewhere, so it has to have had it. */
const FOCUS_MS = 500;
const FOCUS_LOOK_MS = 100;
const noChoices = createStore(() => NO_CHOICES);

const paneDataOf = (
	page: string,
	choice: FleetPageChoice,
	zoom: number | undefined,
): FleetPagePaneData => ({
	page,
	revision: choice.revision,
	publish: choice.publish,
	zoom,
	...(followsNewest(choice) && { follows: true }),
});

interface FleetPagePaneProps {
	workspaceId: string;
	paneId: string;
	data: FleetPagePaneData;
	onDataChange: (data: FleetPagePaneData) => void;
	onFocus: () => void;
	client?: FleetPageClient & FleetPageChoicesClient;
}

/** Mount it with the workspace and page as its key: a session shows one page. */
export function FleetPagePane({
	workspaceId,
	paneId,
	data,
	onDataChange,
	onFocus,
	client = fleetPageClient,
}: FleetPagePaneProps) {
	const { page, revision, publish, follows, zoom } = data;
	const isVisible = useIsTabVisible();
	/** False for a page that loaded in a tab the user hasn't opened yet. */
	const [isSeen, setIsSeen] = useState(isVisible);
	const wantsNewestRef = useRef(followsNewest({ revision, publish, follows }));
	const isFirstWantRef = useRef(true);
	const save = (choice: FleetPageChoice) => {
		// First, as a saved number the user hasn't seen brings the tab forward.
		const shown = session.store.getState().view;
		const { queued, note } = seenPages.getState();
		if (shown?.revision && shown.publish === queued[page]?.publish) {
			note(page, shown.revision);
		}
		const isSaved =
			choice.revision === revision &&
			choice.publish === publish &&
			followsNewest(choice) === !!follows;
		if (!isSaved) onDataChange(paneDataOf(page, choice, zoom));
	};
	const saveRef = useRef(save);
	saveRef.current = save;
	const [session] = useState(
		() =>
			new FleetPageSession(
				client,
				{ workspaceId, page },
				{
					onShown: (choice) => saveRef.current(choice),
					lastShown: { revision, publish, follows },
					isSeen: isVisible,
					onTheWay: pagesOnTheWay,
				},
			),
	);
	const state = useStore(session.store);
	const isAwaiting = state.awaited !== null;
	const refreshMs = state.isFast || isAwaiting ? FAST_REFRESH_MS : REFRESH_MS;
	// A page on its way is timed from when its files are here.
	const isTimed = isVisible && (state.view !== null || !isAwaiting);
	const noteLoaded = useShownTiming(client, isTimed, state.view?.id);

	useEffect(() => {
		fleetPageSessions.setState({ [paneId]: session });
		return () => {
			const { [paneId]: shown, ...others } = fleetPageSessions.getState();
			if (shown === session) fleetPageSessions.setState(others, true);
			session.stop();
		};
	}, [paneId, session]);

	useEffect(() => {
		const opensNewest =
			isFirstWantRef.current && wantsNewestRef.current && publish === undefined;
		isFirstWantRef.current = false;
		void session.want(opensNewest ? {} : { revision, publish, follows });
	}, [session, revision, publish, follows]);

	// The user's first look: a page that loaded before it shows the newest version, as
	// one that loads at the click does, unless the user picked an older one.
	useEffect(() => {
		if (!isVisible || isSeen) return;
		void session.look(wantsNewestRef.current).then(() => setIsSeen(true));
	}, [session, isVisible, isSeen]);

	useEffect(() => {
		if (isVisible) void session.refresh();
	}, [session, isVisible]);

	const isUnfinished = state.view?.revision === null || isAwaiting;
	useEffect(() => {
		if (!isVisible && !isUnfinished) return;
		const timer = setInterval(() => void session.refresh(), refreshMs);
		return () => clearInterval(timer);
	}, [session, isVisible, isUnfinished, refreshMs]);

	const latest = state.history?.latest ?? null;
	const { view, pending, history } = state;
	const choices = usePageChoices(client, view, isVisible, refreshMs);
	const choicesState = useStore(choices?.store ?? noChoices);
	// Each look brings a new `history`, so a switch that failed is tried again.
	useEffect(() => {
		if (!history || !isVisible || !isSeen) return;
		const newer = newerRevision(session.store.getState());
		if (newer === null) return;
		void session.want({ revision: newer, follows: true }, { isUnasked: true });
	}, [session, history, isVisible, isSeen]);

	const root = useRef<HTMLDivElement>(null);
	/** The page's frame with the keyboard, and since when. */
	const held = useRef({ frame: null as Element | null, since: 0 });
	const noteHeld = useCallback(() => {
		const active = document.activeElement;
		const isMine =
			active instanceof HTMLIFrameElement && !!root.current?.contains(active);
		const frame = isMine ? active : null;
		if (frame !== held.current.frame) {
			held.current = { frame, since: performance.now() };
		}
		return frame;
	}, []);
	// Nothing tells this window when the keyboard goes from one frame to another.
	useEffect(() => {
		if (!isVisible) return;
		noteHeld();
		const timer = setInterval(noteHeld, FOCUS_LOOK_MS);
		return () => clearInterval(timer);
	}, [isVisible, noteHeld]);
	useHotkey(
		"FLEET_SEND_PAGE",
		(event) => {
			const frame = noteHeld();
			if (!choices || !frame || event.repeat) return;
			if (performance.now() - held.current.since < FOCUS_MS) return;
			event.preventDefault();
			const request: FleetPageRequest = {
				channel: FLEET_PAGE_CHANNEL,
				type: "send",
			};
			// The frame's origin is opaque, so no address can name it.
			choices.press();
			frame.contentWindow?.postMessage(request, "*");
		},
		{ preventDefault: false },
	);
	const [loadedId, setLoadedId] = useState<string | null>(null);
	const loaded = view?.id === loadedId ? view : null;
	const shownRevision = loaded?.revision ?? null;
	const shownPublish = loaded?.publish ?? null;
	// biome-ignore lint/correctness/useExhaustiveDependencies: each look asks again, as nothing says when the panel opens
	useEffect(() => {
		if (!isVisible || shownPublish === null) return;
		const note = () => {
			const isOnScreen = root.current?.checkVisibility?.({
				visibilityProperty: true,
			});
			if (!isOnScreen || !document.hasFocus()) return;
			const seen = seenPages.getState();
			if (shownRevision === null) seen.noteQueued(page, shownPublish);
			else seen.note(page, shownRevision);
		};
		note();
		window.addEventListener("focus", note);
		return () => window.removeEventListener("focus", note);
	}, [isVisible, page, shownRevision, shownPublish, history]);

	const showNewest = () => {
		if (latest !== null) void session.want({ revision: latest, follows: true });
	};

	return (
		<FleetPageView
			rootRef={root}
			phase={state.phase}
			isBusy={state.isChecking}
			isAwaiting={isAwaiting}
			wait={waitOf(state)}
			oldRevision={
				!followsNewest(state.choice) && view?.revision !== latest
					? (view?.revision ?? null)
					: null
			}
			onShowNewest={showNewest}
			onRetry={() => void session.retry()}
			footer={
				<FleetPageChoices
					key={view?.id}
					{...choicesState}
					onSend={(changes) => void choices?.send(changes)}
				/>
			}
		>
			{/* A frame that moves in its parent loads again, so the new one stays second. */}
			{[view, pending].map(
				(shown) =>
					shown && (
						<FleetPageFrame
							key={shown.id}
							url={shown.url}
							isCover={shown === view && pending !== null}
							isBehind={shown === pending && view !== null}
							zoom={zoom ?? 1}
							onZoomChange={(next) =>
								onDataChange({ ...data, zoom: next === 1 ? undefined : next })
							}
							onLoad={async () => {
								const isShown = () =>
									session.store.getState().view?.id === shown.id;
								const wasShown = isShown();
								if (wasShown) noteLoaded(shown.id);
								await session.arrived(shown.id);
								if (isShown()) setLoadedId(shown.id);
								if (!wasShown && isShown()) noteLoaded(shown.id);
							}}
							onFocus={() => {
								noteHeld();
								onFocus();
							}}
							onTouched={() => noteTouched(workspaceId)}
							choices={shown === view ? choices : null}
						/>
					),
			)}
		</FleetPageView>
	);
}
