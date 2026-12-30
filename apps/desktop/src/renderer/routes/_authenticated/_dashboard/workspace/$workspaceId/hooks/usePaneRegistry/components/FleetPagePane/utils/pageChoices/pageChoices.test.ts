import { beforeEach, describe, expect, test } from "bun:test";
import type {
	FleetPageChange,
	FleetPageStorageCode,
	FleetPageStorageReply,
} from "shared/types/fleet-pages";
import type { StorageRequest } from "../readStorageRequest";
import { type FleetPageChoicesClient, PageChoices } from "./pageChoices";

/** The app's side of `serve`: what's saved, and what the user last sent. */
class FakeStore implements FleetPageChoicesClient {
	values = new Map<string, string>();
	sent = new Map<string, string>();
	sends: { send: string; changes: FleetPageChange[] }[] = [];
	waiting = false;
	unsent = 0;
	refusal: FleetPageStorageCode | null = null;
	/** Set, each write waits for it. */
	writing: Promise<void> | null = null;

	async choices() {
		if (this.refusal) return { ok: false as const, code: this.refusal };
		const { waiting, unsent } = this;
		const values = [...this.values].map(([key, json]) => ({
			key,
			json,
			updatedAt: "2026-12-29T12:00:00Z",
		}));
		const changes = values
			.filter(({ key, json }) => this.sent.get(key) !== json)
			.map(({ key, json }) => ({ key, json }));
		const value = { writable: true, waiting, unsent, values, changes };
		return { ok: true as const, value };
	}

	async saveChoice({ key, json }: FleetPageChange) {
		await this.writing;
		if (this.refusal) return { ok: false as const, code: this.refusal };
		if (json === null) this.values.delete(key);
		else this.values.set(key, json);
		return { ok: true as const, value: null };
	}

	async sendChoices({
		send,
		changes,
	}: {
		send: string;
		changes: FleetPageChange[];
	}) {
		this.sends.push({ send, changes });
		if (this.refusal) return { ok: false as const, code: this.refusal };
		for (const { key, json } of changes) if (json) this.sent.set(key, json);
		return { ok: true as const, value: { delivered: this.waiting } };
	}
}

let service: FakeStore;
let choices: PageChoices;
let told: FleetPageStorageReply[];
let ids = 0;
const post = (reply: FleetPageStorageReply) => void told.push(reply);
const ask = (request: Record<string, unknown>) =>
	choices.hear({ id: ++ids, ...request } as StorageRequest, post);
const save = (key: string, json: string | null) =>
	ask({ op: "save", key, json });
const state = () => choices.store.getState();
const pushes = () => told.filter((reply) => "type" in reply);

beforeEach(() => {
	service = new FakeStore();
	choices = new PageChoices(service, "view-1", 5);
	told = [];
	ids = 0;
});

describe("the page", () => {
	test("reads what was saved, and its write becomes a change", async () => {
		service.values.set("ship", "true");
		await ask({ op: "ready" });
		expect(told).toEqual([
			{
				id: 1,
				ok: true,
				writable: true,
				values: [
					{ key: "ship", value: true, updatedAt: "2026-12-29T12:00:00Z" },
				],
			},
		]);
		await save("note", '"Blue"');
		await choices.refresh();
		expect(told[1]).toEqual({ id: 2, ok: true, writable: true });
		expect(state().changes).toContainEqual({ key: "note", json: '"Blue"' });
		expect(pushes()).toEqual([]);
	});

	test("writes land in the order it made them", async () => {
		const asked = ["1", "2", "3"].map((json) => save("n", json));
		await Promise.all(asked);
		expect(service.values.get("n")).toBe("3");
	});

	test("hears what another Mac changed, but never its own older value", async () => {
		await ask({ op: "ready" });
		service.values.set("ship", "true");
		await choices.refresh();
		expect(pushes()).toHaveLength(1);
		await choices.refresh();
		expect(pushes()).toHaveLength(1);

		service.values.set("ship", "false");
		const looking = choices.refresh();
		const saving = save("ship", "true");
		await Promise.all([looking, saving]);
		await choices.refresh();
		expect(pushes()).toHaveLength(1);
	});

	test("an answer to the page before a reload isn't given to the one after", async () => {
		await ask({ op: "ready" });
		const saving = save("ship", "true");
		const again = ask({ op: "ready" });
		await Promise.all([saving, again]);
		expect(told.map((reply) => "id" in reply && reply.id)).toEqual([1, 3]);
		expect(service.values.get("ship")).toBe("true");
	});

	test("that asks without end is refused, and the user can still send", async () => {
		service.values.set("ship", "true");
		await choices.refresh();
		const { promise, resolve } = Promise.withResolvers<void>();
		service.writing = promise;
		const asked = Array.from({ length: 150 }, (_, i) => save("n", String(i)));
		const sending = choices.send([{ key: "ship", json: "true" }]);
		expect(service.sends).toHaveLength(1);
		resolve();
		await Promise.all([...asked, sending]);
		const refused = told.filter((reply) => "ok" in reply && !reply.ok);
		expect(refused).toHaveLength(50);
		expect(state().error).toBeNull();
	});

	test("a refused write says why until one works", async () => {
		service.refusal = "quota_exceeded";
		await save("ship", "true");
		expect(told[0]).toMatchObject({
			ok: false,
			error: { code: "quota_exceeded" },
		});
		expect(state().error).toBe("quota_exceeded");
		service.refusal = null;
		await save("ship", "true");
		expect(state().error).toBeNull();
	});
});

describe("Send", () => {
	const list = [{ key: "ship", json: "true" }];
	beforeEach(async () => {
		service.values.set("ship", "true");
		await choices.refresh();
	});

	test("delivers the list it was given, not what the page saved since", async () => {
		const shown = state().changes;
		await save("ship", '"delete"');
		await choices.send(shown);
		expect(service.sends.map(({ changes }) => changes)).toEqual([list]);
		expect(state().changes).toEqual([{ key: "ship", json: '"delete"' }]);
		expect(state().outcome).toBeNull();
	});

	test("says whether a session took it, then goes", async () => {
		service.waiting = true;
		await choices.send(list);
		expect(state()).toMatchObject({ changes: [], outcome: "sent" });
		await Bun.sleep(10);
		expect(state().outcome).toBeNull();
	});

	test("stays up while it waits on this Mac", async () => {
		service.unsent = 1;
		await choices.send(list);
		await Bun.sleep(10);
		expect(state()).toMatchObject({ outcome: "saved", unsent: 1 });
		service.unsent = 0;
		await choices.refresh();
		expect(state().outcome).toBeNull();
	});

	test("pressed again after a failure, it's the same Send", async () => {
		service.refusal = "unavailable";
		await choices.send(list);
		expect(state()).toMatchObject({ error: "send", changes: list });
		service.refusal = null;
		await choices.send(list);
		const [first, again] = service.sends;
		expect(again?.send).toBe(first?.send as string);
		expect(state().error).toBeNull();
	});
});

test("a service that can't save leaves nothing to show", async () => {
	service.refusal = "unavailable";
	await choices.refresh();
	await ask({ op: "ready" });
	expect(told[0]).toMatchObject({ ok: false });
	expect(state()).toMatchObject({ changes: [], outcome: null, error: null });
});
