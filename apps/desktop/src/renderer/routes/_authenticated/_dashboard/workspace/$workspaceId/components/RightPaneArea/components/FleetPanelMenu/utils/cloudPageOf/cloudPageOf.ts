import type { Tab } from "@superset/panes";
import { pagesListPageUiId } from "../../../../../../hooks/usePaneRegistry/utils/pagesListPageUiId";
import type {
	PagePaneData,
	PagesListPaneData,
	PaneViewerData,
} from "../../../../../../types";

export interface OpenCloudPage {
	data: PagePaneData;
	/** What `usePagePaneUi` keeps its state under. */
	uiId: string;
}

/** The shared page a tab shows by itself. In a split, the page's own header has its buttons. */
export function cloudPageOf(
	tab: Tab<PaneViewerData> | undefined,
): OpenCloudPage | null {
	const [pane, ...others] = Object.values(tab?.panes ?? {});
	if (!pane || others.length > 0) return null;
	if (pane.kind === "page") {
		return { data: pane.data as PagePaneData, uiId: pane.id };
	}
	if (pane.kind !== "pages-list") return null;
	const { page } = pane.data as PagesListPaneData;
	return page ? { data: page, uiId: pagesListPageUiId(pane.id, page) } : null;
}
