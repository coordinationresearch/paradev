import { createFileRoute } from "@tanstack/react-router";
import { FleetGrid } from "./components/FleetGrid";

export const Route = createFileRoute("/_authenticated/_dashboard/fleet/")({
	component: FleetGrid,
});
