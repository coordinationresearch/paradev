import { useIsTabVisible } from "@superset/panes";
import { useEffect, useRef, useState } from "react";
import { useNow } from "renderer/hooks/useNow";
import { fleetPageClient } from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetPageClient";
import {
	type FleetPageChoice,
	type FleetPageClient,
	FleetPageSession,
	fleetPageSessions,
	followsNewest,
	isStaleCopy,
	newerRevision,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetPageSession";
import { noteTouched } from "renderer/routes/_authenticated/_dashboard/fleet/utils/pageTouches";
import { seenPages } from "renderer/routes/_authenticated/_dashboard/fleet/utils/seenPages";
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
const noChoices = createStore(() => NO_CHOICES);

const paneDataOf = (
	page: string,
	{ revision, ...choice }: FleetPageChoice,
	zoom: number | undefined,
): FleetPagePaneData => ({
	page,
	revision,
	zoom,
	...(followsNewest({ revision, ...choice }) && { follows: true }),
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
	const { page, revision, follows, zoom } = data;
	const isVisible = useIsTabVisible();
	/** False for a page that loaded in a tab the user hasn't opened yet. */
	const [isSeen, setIsSeen] = useState(isVisible);
	const wantsNewestRef = useRef(followsNewest({ revision, follows }));
	const isFirstWantRef = useRef(true);
	// A queued publish has no number to save: the pane keeps its last one.
	const save = (choice: FleetPageChoice) => {
		if (choice.revision === undefined) return;
		const isSaved =
			choice.revision === revision && followsNewest(choice) === !!follows;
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
					lastShown: { revision, follows },
					isSeen: isVisible,
				},
			),
	);
	const state = useStore(session.store);
	const now = useNow(REFRESH_MS).getTime();
	const refreshMs = state.isFast ? FAST_REFRESH_MS : REFRESH_MS;
	const noteLoaded = useShownTiming(client, isVisible, state.view?.id);

	useEffect(() => {
		fleetPageSessions.setState({ [paneId]: session });
		return () => {
			const { [paneId]: shown, ...others } = fleetPageSessions.getState();
			if (shown === session) fleetPageSessions.setState(others, true);
			session.stop();
		};
	}, [paneId, session]);

	useEffect(() => {
		const opensNewest = isFirstWantRef.current && wantsNewestRef.current;
		isFirstWantRef.current = false;
		void session.want(opensNewest ? {} : { revision, follows });
	}, [session, revision, follows]);

	// The user's first look: a page that loaded before it shows the newest version, as
	// one that loads at the click does, unless the user picked an older one.
	useEffect(() => {
		if (!isVisible || isSeen) return;
		void session.look(wantsNewestRef.current).then(() => setIsSeen(true));
	}, [session, isVisible, isSeen]);

	useEffect(() => {
		if (isVisible) void session.refresh();
	}, [session, isVisible]);

	useEffect(() => {
		if (!isVisible) return;
		const timer = setInterval(() => void session.refresh(), refreshMs);
		return () => clearInterval(timer);
	}, [session, isVisible, refreshMs]);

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
	const [loadedId, setLoadedId] = useState<string | null>(null);
	const shownRevision =
		view && view.id === loadedId ? (view.revision ?? null) : null;
	// biome-ignore lint/correctness/useExhaustiveDependencies: each look asks again, as nothing says when the panel opens
	useEffect(() => {
		if (!isVisible || shownRevision === null) return;
		const note = () => {
			const isOnScreen = root.current?.checkVisibility?.({
				visibilityProperty: true,
			});
			if (!isOnScreen || !document.hasFocus()) return;
			seenPages.getState().note(page, shownRevision);
		};
		note();
		window.addEventListener("focus", note);
		return () => window.removeEventListener("focus", note);
	}, [isVisible, page, shownRevision, history]);

	const showNewest = () => {
		if (latest !== null) void session.want({ revision: latest, follows: true });
	};

	return (
		<FleetPageView
			rootRef={root}
			phase={state.phase}
			isBusy={state.isChecking}
			oldRevision={
				!followsNewest(state.choice) && view?.revision !== latest
					? (view?.revision ?? null)
					: null
			}
			isQueued={view !== null && view.revision === null}
			canShowNewest={latest !== null}
			copy={
				state.checkFailed
					? "unchecked"
					: isStaleCopy(state.asOf, Math.max(now, Date.now()))
						? (state.asOf ?? "never")
						: "fresh"
			}
			now={now}
			onShowNewest={showNewest}
			onRetry={() => void session.retry()}
			onCheck={() => void session.check()}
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
							onFocus={onFocus}
							onTouched={() => noteTouched(workspaceId)}
							choices={shown === view ? choices : null}
						/>
					),
			)}
		</FleetPageView>
	);
}
