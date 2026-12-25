interface Layout {
	tabs: readonly { panes: Record<string, unknown> }[];
}

interface LayoutStore {
	getState(): Layout;
}

const opened = new WeakMap<object, { ids: Set<string>; done: boolean }>();

/**
 * Notes the panes a workspace's layout store opened with: the ones in the
 * store and in the saved row, on every render until the layout is ready. A
 * store is made each time a workspace opens, and this runs in that render,
 * before any pane mounts.
 */
export function noteOpenedPanes(
	store: LayoutStore,
	saved: Layout | undefined,
	ready: boolean,
): void {
	let entry = opened.get(store);
	if (entry?.done) return;
	if (!entry) {
		entry = { ids: new Set(), done: false };
		opened.set(store, entry);
	}
	for (const layout of [store.getState(), saved]) {
		for (const tab of layout?.tabs ?? []) {
			for (const id of Object.keys(tab.panes)) entry.ids.add(id);
		}
	}
	if (ready) entry.done = true;
}

/**
 * Whether a pane was in the layout its workspace opened with. A pane in a
 * store nobody noted counts as saved: holding a pane that needn't wait is
 * safe, attaching one that should is not.
 */
export function wasOpenedWith(
	store: object | undefined,
	paneId: string,
): boolean {
	if (!store) return true;
	const entry = opened.get(store);
	return entry === undefined || entry.ids.has(paneId);
}
