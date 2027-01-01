import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { useSettingsSearchQuery } from "renderer/stores/settings-state";
import { getVisibleItemsForSection } from "../utils/settings-search";
import { FleetSettings } from "./components/FleetSettings";

export const Route = createFileRoute("/_authenticated/settings/fleet/")({
	component: FleetSettingsPage,
});

function FleetSettingsPage() {
	const searchQuery = useSettingsSearchQuery();
	const visibleItems = useMemo(
		() => getVisibleItemsForSection({ section: "fleet", searchQuery }),
		[searchQuery],
	);
	return <FleetSettings visibleItems={visibleItems} />;
}
