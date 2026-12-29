import type { GetPaneKey } from "@superset/panes";
import {
	AGENTS_PANE_KIND,
	FLEET_PAGE_PANE_KIND,
	type FleetPagePaneData,
	type PagePaneData,
	type PaneViewerData,
	SUBAGENT_PANE_KIND,
	type SubagentPaneData,
} from "../../types";

export const PULL_REQUEST_PANE_KEY = "pull-request";

export const getPaneKey: GetPaneKey<PaneViewerData> = ({ kind, data }) => {
	switch (kind) {
		case "page":
			return `page:${(data as PagePaneData).slug}`;
		case FLEET_PAGE_PANE_KIND:
			return `fleet-page:${(data as FleetPagePaneData).page}`;
		case SUBAGENT_PANE_KIND: {
			const { terminalId, subagentId } = data as SubagentPaneData;
			return `subagent:${terminalId}:${subagentId}`;
		}
		case AGENTS_PANE_KIND:
			return AGENTS_PANE_KIND;
		case "pull-request":
			return PULL_REQUEST_PANE_KEY;
		default:
			return undefined;
	}
};
