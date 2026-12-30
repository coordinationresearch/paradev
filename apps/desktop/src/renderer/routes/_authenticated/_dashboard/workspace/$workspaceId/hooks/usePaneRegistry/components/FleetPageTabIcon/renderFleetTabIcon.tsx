import type { Tab } from "@superset/panes";
import { FileText } from "lucide-react";
import type { ReactNode } from "react";
import { PageIcon } from "renderer/routes/_authenticated/_dashboard/fleet/components/PageIcon";
import { pageIcon } from "renderer/routes/_authenticated/_dashboard/fleet/utils/pageIcon";
import {
	FLEET_PAGE_PANE_KIND,
	type FleetPagePaneData,
	type PagePaneData,
	type PagesListPaneData,
	type PaneViewerData,
} from "../../../../types";
import { renderBrowserTabIcon } from "../BrowserPane";
import { FleetPageTabIcon } from "./FleetPageTabIcon";

/** Every page has an icon of its own on its tab, beside a site's favicon. */
export function renderFleetTabIcon(tab: Tab<PaneViewerData>): ReactNode {
	const [pane, ...others] = Object.values(tab.panes);
	if (!pane || others.length > 0) return null;
	if (pane.kind === FLEET_PAGE_PANE_KIND) {
		const { page } = pane.data as FleetPagePaneData;
		return <FleetPageTabIcon paneId={pane.id} page={page} />;
	}
	const cloudPage =
		pane.kind === "page"
			? (pane.data as PagePaneData)
			: pane.kind === "pages-list"
				? (pane.data as PagesListPaneData).page
				: undefined;
	if (cloudPage) return <PageIcon icon={pageIcon(cloudPage.title)} />;
	if (pane.kind === "pages-list") return <FileText className="size-3.5" />;
	return renderBrowserTabIcon(tab);
}
