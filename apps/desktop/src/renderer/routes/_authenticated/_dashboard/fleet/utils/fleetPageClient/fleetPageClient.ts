import { expectPrivateAddresses } from "renderer/lib/private-page-addresses";
import { electronTrpcClient } from "renderer/lib/trpc-client";
import type { FleetPagesAnswer } from "shared/types/fleet-pages";
import type { FleetPageClient } from "../fleetPageSession";
import type { PrivatePageListClient } from "../privatePageList";

const orFailed = <T>(
	answer: Promise<FleetPagesAnswer<T>>,
): Promise<FleetPagesAnswer<T>> =>
	answer.catch(() => ({ ok: false, code: "internal" }));

const { fleetPages } = electronTrpcClient;

export const fleetPageClient: FleetPageClient & PrivatePageListClient = {
	list: (workspaceId) => orFailed(fleetPages.list.mutate({ workspaceId })),
	read: (input) => orFailed(fleetPages.read.mutate(input)),
	open: (input) => {
		expectPrivateAddresses();
		return orFailed(fleetPages.open.mutate(input));
	},
	sync: () => orFailed(fleetPages.sync.mutate()),
	release: (paneId) => {
		void fleetPages.release.mutate({ paneId }).catch(() => {});
	},
	loaded: (viewId) => {
		void fleetPages.loaded.mutate({ viewId }).catch(() => {});
	},
};
