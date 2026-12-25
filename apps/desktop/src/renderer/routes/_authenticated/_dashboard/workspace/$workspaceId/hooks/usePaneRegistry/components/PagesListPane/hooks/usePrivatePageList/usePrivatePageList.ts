import { useIsTabVisible } from "@superset/panes";
import { useEffect, useMemo } from "react";
import {
	PrivatePageList,
	type PrivatePageListClient,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/privatePageList";
import { useStore } from "zustand";

const REFRESH_MS = 15_000;

/** Fleet: a list of its own per workspace, so a switch shows no other's titles. */
export function usePrivatePageList(
	client: PrivatePageListClient,
	workspaceId: string,
) {
	const list = useMemo(
		() => new PrivatePageList(client, workspaceId),
		[client, workspaceId],
	);
	const state = useStore(list.store);
	const isVisible = useIsTabVisible();

	useEffect(() => () => list.forget(), [list]);
	useEffect(() => {
		if (!isVisible) return;
		void list.refresh();
		const timer = setInterval(() => void list.refresh(), REFRESH_MS);
		return () => clearInterval(timer);
	}, [isVisible, list]);

	return { ...state, retry: () => void list.refresh() };
}
