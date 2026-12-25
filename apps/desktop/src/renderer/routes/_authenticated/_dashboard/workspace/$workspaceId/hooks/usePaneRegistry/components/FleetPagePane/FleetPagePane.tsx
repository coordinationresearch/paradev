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

const REFRESH_MS = 15_000;

const paneDataOf = (
	page: string,
	{ revision, ...choice }: FleetPageChoice,
): FleetPagePaneData => ({
	page,
	revision,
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
	const { page, revision, follows } = data;
	const isVisible = useIsTabVisible();
	/** False for a page that loaded in a tab the user hasn't opened yet. */
	const [isSeen, setIsSeen] = useState(isVisible);
	const isOpenedRef = useRef(isVisible);
	const wantsNewestRef = useRef(revision === undefined);
	// A queued publish has no number to save: the pane keeps its last one.
	const save = (choice: FleetPageChoice) => {
		// The version the user's reading is saved, and the user hasn't read this one.
		if (choice.revision === undefined || !isOpenedRef.current) return;
		const isSaved =
			choice.revision === revision && followsNewest(choice) === !!follows;
		if (!isSaved) onDataChange(paneDataOf(page, choice));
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

	useEffect(() => {
		fleetPageSessions.setState({ [paneId]: session });
		return () => {
			const { [paneId]: shown, ...others } = fleetPageSessions.getState();
			if (shown === session) fleetPageSessions.setState(others, true);
			session.stop();
		};
	}, [paneId, session]);

	useEffect(() => {
		void session.want({ revision, follows });
	}, [session, revision, follows]);

	// The user's first look: a page that loaded before it shows the newest version, as
	// one that loads at the click does, unless its tab named a version. Until
	// that's settled it offers no newer one.
	useEffect(() => {
		if (!isVisible || isSeen) return;
		isOpenedRef.current = true;
		void session.look(wantsNewestRef.current).then(() => setIsSeen(true));
	}, [session, isVisible, isSeen]);

	useEffect(() => {
		if (!isVisible) return;
		void session.refresh();
		const timer = setInterval(() => void session.refresh(), REFRESH_MS);
		return () => clearInterval(timer);
	}, [session, isVisible]);

	const latest = state.history?.latest ?? null;
	const { view } = state;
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
			offered={isSeen ? offeredRevision(state) : null}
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
					onLoad={() => client.loaded(view.id)}
					onFocus={onFocus}
				/>
			)}
		</FleetPageView>
	);
}
