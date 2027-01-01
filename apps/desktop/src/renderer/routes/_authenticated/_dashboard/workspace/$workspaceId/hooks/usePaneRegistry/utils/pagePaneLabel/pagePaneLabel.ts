import { msg } from "@lingui/core/macro";
import { i18n } from "@superset/i18n";
import { pageName } from "renderer/routes/_authenticated/_dashboard/fleet/utils/pageIcon";
import type { PagePaneData } from "../../../../types";

export function pagePaneLabel(data: PagePaneData): string {
	return (
		pageName(data.title?.trim() ?? "") ||
		data.slug.trim() ||
		i18n._(msg({ message: "Untitled Page" }))
	);
}
