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
 * `holds` the open project or section around it.
 */
export type OpenMark = "here" | "holds";

const CopySectionContext = createContext<RowSection>("lanes");

/** Says which section the rows inside are copies in. */
export const CopySectionProvider = CopySectionContext.Provider;

/** The section of the one row that marks the open session: the copy the user used while it's on screen, else its own. */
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
	const section = useContext(CopySectionContext);
	const isHere = useRowPlacesStore(
		({ places, copies }) =>
			isActive && openSectionOf(places, copies, workspaceId) === section,
	);
	return isHere ? "here" : undefined;
}

/** For the header over `workspaces`: a project's, a folder's, or the section's own. */
export function useHeaderOpenMark(
	isCollapsed: boolean,
	workspaces: readonly { id: string }[],
	section: RowSection = "lanes",
): OpenMark | undefined {
	const openId = useRouterState({
		select: (state) =>
			workspaces.find(({ id }) => isWorkspaceRouteActive(state, id))?.id,
	});
	const isIn = useRowPlacesStore(
		({ places, copies }) =>
			openId !== undefined && openSectionOf(places, copies, openId) === section,
	);
	if (!isIn) return undefined;
	return isCollapsed ? "here" : "holds";
}
