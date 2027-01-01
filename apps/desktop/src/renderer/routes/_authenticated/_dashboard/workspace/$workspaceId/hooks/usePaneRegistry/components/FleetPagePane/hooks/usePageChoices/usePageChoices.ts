import { useEffect, useMemo } from "react";
import type { FleetPageView } from "shared/types/fleet-pages";
import {
	type FleetPageChoicesClient,
	PageChoices,
} from "../../utils/pageChoices";

/** Null for a page that can't save values. */
export function usePageChoices(
	client: FleetPageChoicesClient,
	view: FleetPageView | null,
	isVisible: boolean,
	refreshMs: number,
): PageChoices | null {
	const viewId = view?.scripts ? view.id : null;
	const choices = useMemo(
		() => (viewId === null ? null : new PageChoices(client, viewId)),
		[client, viewId],
	);

	useEffect(() => () => choices?.stop(), [choices]);

	useEffect(() => {
		if (!choices || !isVisible) return;
		void choices.refresh();
		const timer = setInterval(() => void choices.refresh(), refreshMs);
		return () => clearInterval(timer);
	}, [choices, isVisible, refreshMs]);

	// Once the user has left the page, what it saves late isn't what the user sent.
	useEffect(() => {
		if (!isVisible) choices?.endPress();
	}, [choices, isVisible]);

	return choices;
}
