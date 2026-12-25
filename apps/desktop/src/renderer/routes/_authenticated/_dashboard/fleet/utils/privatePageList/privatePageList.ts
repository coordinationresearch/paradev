import type {
	FleetPageSummary,
	FleetPagesAnswer,
} from "shared/types/fleet-pages";
import { createStore } from "zustand/vanilla";

export interface PrivatePageListClient {
	list(workspaceId: string): Promise<FleetPagesAnswer<FleetPageSummary[]>>;
}

export interface PrivatePageListState {
	/** Null while private pages are off, or before the first answer. */
	pages: FleetPageSummary[] | null;
	failed: boolean;
}

const START: PrivatePageListState = { pages: null, failed: false };

/** One workspace's private pages, titles included, in memory only. */
export class PrivatePageList {
	private asked = 0;
	private answered = 0;
	readonly store = createStore<PrivatePageListState>(() => START);

	constructor(
		private readonly client: PrivatePageListClient,
		private readonly workspaceId: string,
	) {}

	async refresh(): Promise<void> {
		const turn = ++this.asked;
		const answer = await this.client.list(this.workspaceId);
		// A look started later has answered: this one is older news.
		if (turn < this.answered) return;
		this.answered = turn;
		if (answer.ok) this.store.setState({ pages: answer.value, failed: false });
		else if (answer.code === "disabled") this.store.setState(START);
		else {
			const { pages } = this.store.getState();
			this.store.setState({ pages: pages ?? [], failed: true });
		}
	}

	/** Drops the titles, and every answer still on its way. */
	forget(): void {
		this.asked += 1;
		this.answered = this.asked;
		this.store.setState(START);
	}
}

/** Runs here, in the window: a filter on private titles never leaves it. */
export function matchingPrivatePages(
	pages: FleetPageSummary[],
	filter: string,
): FleetPageSummary[] {
	const wanted = filter.trim().toLowerCase();
	if (!wanted) return pages;
	return pages.filter((page) => page.title.toLowerCase().includes(wanted));
}
