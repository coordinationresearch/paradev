import { expectPrivateAddresses } from "renderer/lib/private-page-addresses";
import { electronTrpcClient } from "renderer/lib/trpc-client";
import type { FleetPageChoicesClient } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/FleetPagePane/utils/pageChoices";
import type {
	FleetPageHistory,
	FleetPagePicture,
	FleetPageStorageAnswer,
	FleetPagesAnswer,
	FleetPagesStatus,
} from "shared/types/fleet-pages";
import type { FleetPageClient } from "../fleetPageSession";
import type { PrivatePageListClient } from "../privatePageList";

const orFailed = <T>(
	answer: Promise<FleetPagesAnswer<T>>,
): Promise<FleetPagesAnswer<T>> =>
	answer.catch(() => ({ ok: false, code: "internal" }));

const orUnavailable = <T>(
	answer: Promise<FleetPageStorageAnswer<T>>,
): Promise<FleetPageStorageAnswer<T>> =>
	answer.catch(() => ({ ok: false, code: "unavailable" }));

const { fleetPages } = electronTrpcClient;

interface PageReadClient {
	history(input: {
		workspaceId: string;
		page: string;
	}): Promise<FleetPagesAnswer<FleetPageHistory>>;
	status(): Promise<FleetPagesStatus>;
	pictures(input: {
		workspaceId: string;
		page: string;
	}): Promise<FleetPagesAnswer<FleetPagePicture[]>>;
}

export const fleetPageClient: FleetPageClient &
	FleetPageChoicesClient &
	PrivatePageListClient &
	PageReadClient = {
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
	status: () =>
		fleetPages.status
			.mutate()
			.catch(() => ({ on: false, noAnswer: true }) as const),
	history: (input) => orFailed(fleetPages.history.mutate(input)),
	pictures: (input) => orFailed(fleetPages.pictures.mutate(input)),
	choices: (viewId) => orUnavailable(fleetPages.choices.mutate({ viewId })),
	saveChoice: (input) => orUnavailable(fleetPages.saveChoice.mutate(input)),
	sendChoices: (input) => orUnavailable(fleetPages.sendChoices.mutate(input)),
	sync: () => orFailed(fleetPages.sync.mutate()),
	release: (paneId) => {
		void fleetPages.release.mutate({ paneId }).catch(() => {});
	},
	drop: (viewId) => {
		void fleetPages.drop.mutate({ viewId }).catch(() => {});
	},
	loaded: (viewId) => fleetPages.loaded.mutate({ viewId }).catch(() => false),
	shown: (timing) => {
		void fleetPages.shown.mutate(timing).catch(() => {});
	},
};
