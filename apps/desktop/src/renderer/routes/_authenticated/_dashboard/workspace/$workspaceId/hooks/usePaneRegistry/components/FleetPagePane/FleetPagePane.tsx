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
	// A queued publish has no number to save: the pane keeps its last one.
	const save = (choice: FleetPageChoice) => {
		if (choice.revision === undefined) return;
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
	const isVisible = useIsTabVisible();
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
			offered={offeredRevision(state)}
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
