import { describe, expect, test } from "bun:test";
import type { UseHostWorkspacesResult } from "renderer/hooks/host-workspaces/useHostWorkspaces";
import { createHostWorkspacesStore } from "./hostWorkspacesStore";

const value = (name: string) =>
	({ workspaces: [{ id: "w1", name }] }) as unknown as UseHostWorkspacesResult;

describe("host workspaces store", () => {
	test("get returns the newest value as soon as it is set", () => {
		const store = createHostWorkspacesStore(value("a"));
		const next = value("b");
		store.set(next);
		expect(store.get()).toBe(next);
	});

	test("publish tells subscribers once per new value", () => {
		const store = createHostWorkspacesStore(value("a"));
		let calls = 0;
		const unsubscribe = store.subscribe(() => calls++);
		store.publish();
		expect(calls).toBe(0);
		store.set(value("b"));
		store.publish();
		store.publish();
		expect(calls).toBe(1);
		unsubscribe();
		store.set(value("c"));
		store.publish();
		expect(calls).toBe(1);
	});
});
