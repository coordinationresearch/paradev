import {
	type Context,
	createContext,
	createElement,
	type ReactNode,
	use,
	useCallback,
	useContext,
	useLayoutEffect,
	useState,
	useSyncExternalStore,
} from "react";
import type { UseHostWorkspacesResult } from "renderer/hooks/host-workspaces/useHostWorkspaces";

/**
 * The window's workspace list as a store, beside HostWorkspacesContext.
 * The list changes about once a second while agents run (a session's name
 * ticks, a stamp moves), and every sidebar row read the context only to act
 * on a click, so each change re-rendered all ~140 rows and ~7,000
 * components. Rows read through here re-render only when what they select
 * changes.
 */
export interface HostWorkspacesStore {
	get: () => UseHostWorkspacesResult;
	subscribe: (listener: () => void) => () => void;
	/** Takes the value at render; `publish` tells subscribers after commit. */
	set: (value: UseHostWorkspacesResult) => void;
	publish: () => void;
}

export function createHostWorkspacesStore(
	initial: UseHostWorkspacesResult,
): HostWorkspacesStore {
	let value = initial;
	let published = initial;
	const listeners = new Set<() => void>();
	return {
		get: () => value,
		subscribe: (listener) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		set: (next) => {
			value = next;
		},
		publish: () => {
			if (published === value) return;
			published = value;
			for (const listener of listeners) listener();
		},
	};
}

const HostWorkspacesStoreContext = createContext<HostWorkspacesStore | null>(
	null,
);

export function HostWorkspacesStoreProvider({
	value,
	children,
}: {
	value: UseHostWorkspacesResult;
	children: ReactNode;
}) {
	const [store] = useState(() => createHostWorkspacesStore(value));
	store.set(value);
	useLayoutEffect(() => {
		store.set(value);
		store.publish();
	});
	return createElement(
		HostWorkspacesStoreContext.Provider,
		{ value: store },
		children,
	);
}

/**
 * A stable getter for the latest workspace list, for code that reads it in
 * an event handler. Outside the store (a test that provides only the
 * context) it falls back to the context, re-rendering as before.
 */
export function useHostWorkspacesReader(
	fallback: Context<UseHostWorkspacesResult | null>,
): () => UseHostWorkspacesResult {
	const store = useContext(HostWorkspacesStoreContext);
	const value = store ? null : use(fallback);
	const read = useCallback(() => {
		if (store) return store.get();
		if (!value) throw new Error("used outside HostWorkspacesProvider");
		return value;
	}, [store, value]);
	return read;
}

/**
 * Subscribes to one value picked from the workspace list. `select` must
 * return a primitive or an object that keeps its identity while unchanged.
 */
export function useHostWorkspacesSelector<T>(
	fallback: Context<UseHostWorkspacesResult | null>,
	select: (value: UseHostWorkspacesResult) => T,
): T {
	const store = useContext(HostWorkspacesStoreContext);
	if (!store) {
		const value = use(fallback);
		if (!value) throw new Error("used outside HostWorkspacesProvider");
		return select(value);
	}
	// biome-ignore lint/correctness/useHookAtTopLevel: a component is either inside the store or not for its whole life
	return useSyncExternalStore(store.subscribe, () => select(store.get()));
}
