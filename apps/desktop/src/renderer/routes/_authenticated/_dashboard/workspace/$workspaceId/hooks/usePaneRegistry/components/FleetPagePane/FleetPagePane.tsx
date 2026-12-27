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
	offeredRevision,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetPageSession";
import { useStore } from "zustand";
import type { FleetPagePaneData } from "../../../../types";
import { FleetPageFrame } from "./components/FleetPageFrame";
import { FleetPageView } from "./components/FleetPageView";
import { useShownTiming } from "./hooks/useShownTiming";

const REFRESH_MS = 15_000;
/** While one process answers every look. */
const FAST_REFRESH_MS = 3_000;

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
	client?: FleetPageClient;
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
	const isOpenedRef = useRef(isVisible);
	const wantsNewestRef = useRef(followsNewest({ revision, follows }));
	const isFirstWantRef = useRef(true);
	const [touchedView, setTouchedView] = useState<string | null>(null);
	// A queued publish has no number to save: the pane keeps its last one.
	const save = (choice: FleetPageChoice) => {
		// The version the user's reading is saved, and the user hasn't read this one.
		if (choice.revision === undefined || !isOpenedRef.current) return;
		const isSaved =
			choice.revision === revision && followsNewest(choice) === !!follows;
		if (!isSaved) onDataChange(paneDataOf(page, choice, zoom));
	};
	const saveRef = useRef(save);
	saveRef.current = save;
	const [session] = useState(
		() =>
			new FleetPageSession(client, { workspaceId, page }, Date.now, (choice) =>
				saveRef.current(choice),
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
	// one that loads at the click does, unless the user picked an older one. Until
	// that's settled it offers no newer one.
	useEffect(() => {
		if (!isVisible || isSeen) return;
		isOpenedRef.current = true;
		void session.look(wantsNewestRef.current).then(() => setIsSeen(true));
	}, [session, isVisible, isSeen]);

	useEffect(() => {
		if (!isVisible) return;
		void session.refresh();
		return () => setTouchedView(null);
	}, [session, isVisible]);

	useEffect(() => {
		if (!isVisible) return;
		const timer = setInterval(() => void session.refresh(), refreshMs);
		return () => clearInterval(timer);
	}, [session, isVisible, refreshMs]);

	const latest = state.history?.latest ?? null;
	const { view } = state;
	const offered = isSeen ? offeredRevision(state) : null;
	const isReading = view !== null && touchedView === view.id;

	// Fleet: a newer version takes the page's place until the user scrolls, clicks or
	// types in it. From then on it's offered, so nothing moves under the user.
	useEffect(() => {
		if (offered === null || !isVisible || isReading) return;
		void session.want(
			{ revision: offered, follows: true },
			{ isUnasked: true },
		);
	}, [session, offered, isVisible, isReading]);

	const showNewest = () => {
		if (latest !== null) void session.want({ revision: latest, follows: true });
	};

	return (
		<FleetPageView
			phase={state.phase}
			isBusy={state.isChecking}
			oldRevision={
				!followsNewest(state.choice) && view?.revision !== latest
					? (view?.revision ?? null)
					: null
			}
			isQueued={view !== null && view.revision === null}
			canShowNewest={latest !== null}
			offered={isReading ? offered : null}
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
		>
			{view && (
				<FleetPageFrame
					key={view.id}
					url={view.url}
					zoom={zoom ?? 1}
					onZoomChange={(next) =>
						onDataChange({ ...data, zoom: next === 1 ? undefined : next })
					}
					onLoad={() => {
						noteLoaded(view.id);
						client.loaded(view.id);
					}}
					onTouch={() => {
						setTouchedView(view.id);
						session.stay();
					}}
					onFocus={onFocus}
				/>
			)}
		</FleetPageView>
	);
}
