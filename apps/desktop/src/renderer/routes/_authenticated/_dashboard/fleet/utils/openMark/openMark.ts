import { useRouterState } from "@tanstack/react-router";
import { createContext, useContext } from "react";
import { isWorkspaceRouteActive } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/isWorkspaceRouteActive";
import {
	type CopySection,
	type RowPlace,
	type RowSection,
	useRowPlacesStore,
} from "../rowPlaces";

/**
 * How a sidebar row shows where the user is, as `data-fleet-open`, which globals.css
 * colors: `here` is the open session's row, or the folded header it's under, and
 * `holds` the open project, folder or section around it.
 * `also` is each other row of the open
 * session, or the folded header over one. ⌘↑ and ⌘↓ go on from `here`.
 */
export type OpenMark = "here" | "holds" | "also";

const CopySectionContext = createContext<RowSection>("lanes");

/** Says which section the rows inside are copies in. */
export const CopySectionProvider = CopySectionContext.Provider;

export const useRowSection = (): RowSection => useContext(CopySectionContext);

/** The section of the open session's `here` row: the copy the user used while it's on screen, else its own. */
export function openSectionOf(
	places: readonly RowPlace[],
	copies: Readonly<Record<CopySection, readonly string[]>>,
	openId: string,
): RowSection {
	const section = places.find((place) => place.id === openId)?.section;
	return section && section !== "lanes" && copies[section].includes(openId)
		? section
		: "lanes";
}

export function useRowOpenMark(
	workspaceId: string,
	isActive: boolean,
): OpenMark | undefined {
	const section = useRowSection();
	const isHere = useRowPlacesStore(
		({ places, copies }) =>
			isActive && openSectionOf(places, copies, workspaceId) === section,
	);
	if (!isActive) return undefined;
	return isHere ? "here" : "also";
}

/** The open session's id when it is one of `workspaces`. */
export function useOpenIdIn(
	workspaces: readonly { id: string }[],
): string | undefined {
	return useRouterState({
		select: (state) =>
			workspaces.find(({ id }) => isWorkspaceRouteActive(state, id))?.id,
	});
}

/** For the header over `workspaces`: a project's, a folder's, or the section's own. */
export function useHeaderOpenMark(
	isCollapsed: boolean,
	workspaces: readonly { id: string }[],
	section: RowSection = "lanes",
): OpenMark | undefined {
	const openId = useOpenIdIn(workspaces);
	const isIn = useRowPlacesStore(
		({ places, copies }) =>
			openId !== undefined && openSectionOf(places, copies, openId) === section,
	);
	if (openId === undefined) return undefined;
	if (isCollapsed) return isIn ? "here" : "also";
	return isIn ? "holds" : undefined;
}
