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
	// With no word from main, the page on screen stays.
	read: (input) =>
		fleetPages.read
			.mutate(input)
			.catch(() => ({ ok: false, code: "internal", serving: true })),
	open: (input) => {
		expectPrivateAddresses();
		return orFailed(fleetPages.open.mutate(input));
	},
	sync: () => orFailed(fleetPages.sync.mutate()),
	stay: (paneId) => {
		void fleetPages.stay.mutate({ paneId }).catch(() => {});
	},
	release: (paneId) => {
		void fleetPages.release.mutate({ paneId }).catch(() => {});
	},
	loaded: (viewId) => {
		void fleetPages.loaded.mutate({ viewId }).catch(() => {});
	},
	shown: (timing) => {
		void fleetPages.shown.mutate(timing).catch(() => {});
	},
};
