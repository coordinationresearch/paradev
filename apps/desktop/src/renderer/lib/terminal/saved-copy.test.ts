import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	expect,
	test,
} from "bun:test";
import type { createRelaySocket } from "@superset/workspace-client/relay-socket";
import type { SavedTerminalCopy } from "shared/types/saved-copies";
import { getDefaultTerminalAppearance } from "./appearance";
import { savedCopies } from "./saved-copies-files";
import { terminalRuntimeRegistry as registry } from "./terminal-runtime-registry";
import type { TerminalTransport } from "./terminal-ws-transport";

type Listener = (event: { data?: unknown; code?: unknown }) => void;

/** The relay socket, opened and fed by the test. */
class FakeSocket {
	static made: FakeSocket[] = [];
	readyState = 0;
	binaryType: BinaryType = "blob";
	retryCount = 0;
	sent: { type: string; data?: string }[] = [];
	private readonly listeners = new Map<string, Set<Listener>>();
	constructor(readonly options: { buildUrl: () => string }) {
		FakeSocket.made.push(this);
	}
	get seq() {
		return new URL(this.options.buildUrl()).searchParams.get("seq");
	}
	addEventListener(type: string, listener: Listener) {
		const set = this.listeners.get(type) ?? new Set();
		this.listeners.set(type, set.add(listener));
	}
	send(data: string) {
		this.sent.push(JSON.parse(data));
	}
	close() {
		this.drop(1000);
	}
	reconnect() {
		this.readyState = 0;
	}
	get inputs() {
		return this.sent.filter((m) => m.type === "input").map((m) => m.data);
	}
	drop(code = 1006) {
		this.readyState = 3;
		this.emit("close", { code });
	}
	attach(
		synced: { mode: "exact" | "tail" | "reanchor"; seq: number; head?: number },
		output = "",
	) {
		this.readyState = 1;
		this.say({ type: "attached", terminalId: "any" });
		this.say({ type: "synced", epoch: "e1", ...synced });
		if (output) this.output(output);
	}
	say(message: object) {
		this.emit("message", { data: JSON.stringify(message) });
	}
	output(text: string) {
		const bytes = new TextEncoder().encode(text);
		this.emit("message", { data: bytes.buffer });
	}
	private emit(type: string, event: Parameters<Listener>[0]) {
		for (const listener of this.listeners.get(type) ?? []) listener(event);
	}
}

const URL_1 = "ws://host.test/terminal/one";
const SAVED_AT = 1_700_000_000_000;
let ids: string[] = [];
let count = 0;

function newId(): string {
	const id = `saved-copy-${++count}`;
	ids.push(id);
	return id;
}

/** The files main keeps. */
let files = new Map<string, SavedTerminalCopy>();
const realFiles = Reflect.get(savedCopies, "files");

/** A file from an earlier run, read as its pane opens. */
async function store(id: string, text: string, { seq = 100, cols = 80 } = {}) {
	files.set(id, {
		terminalId: id,
		hostId: "host",
		workspaceId: "ws",
		currentAt: SAVED_AT,
		cols,
		rows: 24,
		anchor: { epoch: "e1", seq },
		proven: true,
		buffer: text,
	});
	await savedCopies.load(id);
}

function transportOf(id: string): TerminalTransport {
	return (
		registry as unknown as {
			getEntry(id: string): { transport: TerminalTransport };
		}
	).getEntry(id).transport;
}

function mount(id: string, { held = true, keepsCopy = true } = {}) {
	registry.mount(
		id,
		document.createElement("div"),
		getDefaultTerminalAppearance(),
		id,
		{ held, keepsCopy },
	);
	transportOf(id)._createSocket = ((options: { buildUrl: () => string }) =>
		new FakeSocket(options)) as unknown as typeof createRelaySocket;
}

function connect(id: string): FakeSocket {
	registry.connect(id, URL_1);
	const socket = FakeSocket.made.at(-1);
	if (!socket) throw new Error("no socket");
	return socket;
}

/** Everything written so far is parsed. */
async function parsed(id: string) {
	transportOf(id)._writeCoalescer?.flushSync();
	const terminal = registry.getTerminal(id);
	await new Promise<void>((done) => {
		if (terminal) terminal.write("", done);
		else done();
	});
	await Promise.resolve();
}

async function text(id: string): Promise<string> {
	await parsed(id);
	const buffer = registry.getTerminal(id)?.buffer.active;
	if (!buffer) return "";
	return Array.from(
		{ length: buffer.length },
		(_, row) => buffer.getLine(row)?.translateToString(true) ?? "",
	)
		.join("\n")
		.trimEnd();
}

// xterm measures its cells on a canvas, which this DOM doesn't draw.
const canvases = [globalThis.HTMLCanvasElement, globalThis.OffscreenCanvas]
	.filter(Boolean)
	.map(({ prototype }) => ({
		prototype,
		real: Object.getOwnPropertyDescriptor(prototype, "getContext"),
	}));
beforeAll(() => {
	const context = {
		measureText: () => ({ width: 7 }),
		fillRect() {},
		clearRect() {},
		getImageData: () => ({ data: new Uint8ClampedArray(4) }),
	};
	for (const { prototype } of canvases) {
		Object.defineProperty(prototype, "getContext", {
			configurable: true,
			value: () => context,
		});
	}
});
afterAll(() => {
	Object.assign(savedCopies, { files: realFiles });
	for (const { prototype, real } of canvases) {
		if (real) Object.defineProperty(prototype, "getContext", real);
	}
});

/** The catch-up and lost-link delays, short enough to wait for. */
const settle = () => new Promise((done) => setTimeout(done, 20));

beforeEach(() => {
	Object.assign(registry, {
		linkLostMs: 5,
		leaveSaveMs: 5,
		catchUpTiming: { repaintMs: 5, quietMs: 60_000 },
	});
	files = new Map();
	Object.assign(savedCopies, {
		files: {
			read: async (id: string) => files.get(id) ?? null,
			write: async (copy: SavedTerminalCopy) => {
				files.set(copy.terminalId, copy);
				return true;
			},
			removeTerminal: async (id: string) => files.delete(id),
		},
	});
	FakeSocket.made = [];
	ids = [];
});
afterEach(() => {
	for (const id of ids) registry.dispose(id);
});

test("a held pane shows its copy and opens no socket", async () => {
	const id = newId();
	await store(id, "one\r\ntwo");
	mount(id);

	expect(await text(id)).toBe("one\ntwo");
	expect(registry.getSavedCopy(id)).toEqual({
		savedAt: SAVED_AT,
		phase: "waiting",
		downSince: expect.any(Number),
		typed: null,
	});
	expect(FakeSocket.made).toHaveLength(0);
	expect(registry.has(id)).toBe(false);
});

test("an exact catch-up adds only what came after the copy, then it is live", async () => {
	const id = newId();
	await store(id, "one\r\ntwo");
	mount(id);
	const socket = connect(id);
	expect(socket.seq).toBe("e1:100");
	expect(registry.has(id)).toBe(true);
	expect(registry.getSavedCopy(id)?.phase).toBe("waiting");

	const missed = "\r\nthree\r\nfour";
	socket.attach({ mode: "exact", seq: 100, head: 100 + missed.length });
	socket.output(missed.slice(0, 5));
	await parsed(id);
	expect(registry.getSavedCopy(id)?.phase).toBe("catching-up");
	socket.output(missed.slice(5));
	expect(await text(id)).toBe("one\ntwo\nthree\nfour");
	expect(registry.getSavedCopy(id)).toBeNull();
});

test("a reanchor stays a copy until the program repaints", async () => {
	const id = newId();
	await store(id, "old");
	mount(id);
	const socket = connect(id);
	socket.attach({ mode: "reanchor", seq: 900 });
	await parsed(id);
	expect(registry.getSavedCopy(id)?.phase).toBe("catching-up");
	socket.say({ type: "size", cols: 80, rows: 24 });
	socket.output("\x1b[H\x1b[2Jnew");
	expect(await text(id)).toBe("new");
	await settle();
	await parsed(id);
	expect(registry.getSavedCopy(id)).toBeNull();
});

test("the cursor blinks only once the pane is live", async () => {
	const id = newId();
	await store(id, "one");
	mount(id);
	const blinks = () => registry.getTerminal(id)?.options.cursorBlink;
	const appearance = { ...getDefaultTerminalAppearance(), cursorBlink: true };
	registry.updateAppearance(id, appearance);
	expect(blinks()).toBe(false);

	const socket = connect(id);
	socket.attach({ mode: "exact", seq: 100, head: 100 });
	await parsed(id);
	expect(registry.getSavedCopy(id)).toBeNull();
	expect(blinks()).toBe(true);

	socket.drop();
	await settle();
	expect(registry.getSavedCopy(id)?.phase).toBe("waiting");
	expect(blinks()).toBe(false);
});

test("a link that drops during the catch-up waits again, at the same age", async () => {
	const id = newId();
	await store(id, "one");
	mount(id);
	const socket = connect(id);
	socket.attach({ mode: "exact", seq: 100, head: 200 });
	socket.drop();
	await parsed(id);
	expect(registry.getSavedCopy(id)).toEqual({
		savedAt: SAVED_AT,
		phase: "waiting",
		downSince: expect.any(Number),
		typed: null,
	});
	registry.detach(id);
	await settle();
	expect(files.get(id)?.currentAt).toBe(SAVED_AT);
});

test("a copy laid out for another width asks for a repaint, other rows don't", async () => {
	const wider = newId();
	await store(wider, "one");
	mount(wider);
	registry.getTerminal(wider)?.resize(100, 24);
	expect(connect(wider).seq).toBe("none");

	const taller = newId();
	await store(taller, "one");
	mount(taller);
	registry.getTerminal(taller)?.resize(80, 40);
	expect(connect(taller).seq).toBe("e1:100");
});

test("a pane with no copy starts from the host's own history", async () => {
	const id = newId();
	mount(id, { held: false });
	const socket = connect(id);
	expect(socket.seq).toBe("new");
	socket.attach({ mode: "tail", seq: 0, head: 5 }, "hello");
	expect(await text(id)).toBe("hello");
});

test("leaving held panes keeps no terminal and changes no copy", async () => {
	const held = Array.from({ length: 20 }, () => newId());
	for (const id of held) await store(id, `copy of ${id}`);
	const before = new Map(files);
	for (const id of held) mount(id);
	for (const id of held) registry.detach(id);

	expect(held.filter((id) => registry.getTerminal(id))).toEqual([]);
	await Promise.resolve();
	expect(files).toEqual(before);
});

test("a held pane left and opened again is still held, on the same copy", async () => {
	const id = newId();
	await store(id, "one");
	mount(id);
	registry.detach(id);
	expect(registry.has(id)).toBe(false);
	mount(id);
	expect(await text(id)).toBe("one");
	expect(registry.getSavedCopy(id)?.savedAt).toBe(SAVED_AT);
	expect(connect(id).seq).toBe("e1:100");
});

test("releasing a held pane keeps the copy as it was", async () => {
	const id = newId();
	await store(id, "one");
	const before = new Map(files);
	mount(id);
	registry.release(id);
	expect(registry.getTerminal(id)).toBeNull();
	await Promise.resolve();
	expect(files).toEqual(before);
});

const type = (id: string, keys: string) =>
	registry.getTerminal(id)?.input(keys, true);

test("keys typed over a copy wait, then go out in order on an unchanged screen", async () => {
	const id = newId();
	await store(id, "Continue?");
	mount(id);
	await parsed(id);
	type(id, "y");
	const socket = connect(id);
	type(id, "es");
	socket.attach({ mode: "exact", seq: 100, head: 104 });
	type(id, "\r");
	expect(socket.inputs).toEqual([]);
	expect(registry.getSavedCopy(id)?.typed?.data).toBe("yes\r");
	expect(await text(id)).toBe("Continue?");

	socket.output("\x1b[0m");
	await parsed(id);
	expect(socket.inputs).toEqual(["yes\r"]);
	expect(registry.getUnsentKeys(id)).toBeNull();
	type(id, "x");
	expect(socket.inputs).toEqual(["yes\r", "x"]);
});

test("a changed screen sends nothing until the user says so", async () => {
	const id = newId();
	await store(id, "Continue?");
	mount(id);
	await parsed(id);
	type(id, "1\r");
	const socket = connect(id);
	const missed = "\r\nDelete it?";
	socket.attach({ mode: "exact", seq: 100, head: 100 + missed.length }, missed);
	await parsed(id);
	expect(socket.inputs).toEqual([]);
	expect(registry.getUnsentKeys(id)).toMatchObject({
		keys: { data: "1\r" },
		reason: "changed",
	});
	registry.resolveUnsentKeys(id, "send");
	expect(socket.inputs).toEqual(["1\r"]);
	expect(registry.getUnsentKeys(id)).toBeNull();
});

async function openPane() {
	const id = newId();
	mount(id);
	const socket = connect(id);
	socket.attach({ mode: "exact", seq: 0, head: 0 });
	await parsed(id);
	return { id, socket };
}

test("keys typed while an answer goes in wait for it, then go in order", async () => {
	const { id, socket } = await openPane();
	const release = registry.holdKeys(id);
	expect(registry.areKeysHeld(id)).toBe(true);
	type(id, "a");
	type(id, "\r");
	expect(socket.inputs).toEqual([]);
	release(true);
	expect(registry.areKeysHeld(id)).toBe(false);
	type(id, "b");
	release(true);
	expect(socket.inputs).toEqual(["a", "\r", "b"]);
	expect(registry.getUnsentKeys(id)).toBeNull();
});

test("keys typed on an answer that may not have gone in wait for the user's say", async () => {
	const { id, socket } = await openPane();
	const release = registry.holdKeys(id);
	type(id, "a");
	type(id, "\r");
	release(false);
	expect(socket.inputs).toEqual([]);
	expect(registry.getUnsentKeys(id)?.keys.data).toBe("a\r");

	// Nor do they go in under the next answer.
	const next = registry.holdKeys(id);
	registry.resolveUnsentKeys(id, "send");
	expect(socket.inputs).toEqual([]);
	next(true);
	registry.resolveUnsentKeys(id, "send");
	expect(socket.inputs).toEqual(["a\r"]);
});

test("keys held over a lost link wait for the user's say, even once it's back", async () => {
	const { id, socket } = await openPane();
	const release = registry.holdKeys(id);
	type(id, "a\r");
	socket.drop();
	socket.attach({ mode: "exact", seq: 0, head: 0 });
	await parsed(id);
	// It may be another session now, so this waits too.
	type(id, "\x03");
	release(true);
	expect(socket.inputs).toEqual([]);
	expect(registry.getUnsentKeys(id)?.keys.data).toBe("a\r\x03");
});

test("keys held on a pane that still catches up wait for the user's say", async () => {
	const id = newId();
	await store(id, "Continue?");
	mount(id);
	await parsed(id);
	const socket = connect(id);
	socket.attach({ mode: "reanchor", seq: 900 });
	const release = registry.holdKeys(id);
	type(id, "y\r");
	release(true);
	expect(socket.inputs).toEqual([]);
	expect(registry.getUnsentKeys(id)?.keys.data).toBe("y\r");
});

test("Escape and Ctrl+C don't wait for an answer, and Ctrl+C drops what does", async () => {
	const { id, socket } = await openPane();
	const release = registry.holdKeys(id);
	type(id, "a");
	type(id, "\x1b");
	type(id, "\x1b[27u");
	expect(socket.inputs).toEqual(["\x1b", "\x1b[27u"]);
	type(id, "\x03");
	type(id, "b");
	release(true);
	expect(socket.inputs).toEqual(["\x1b", "\x1b[27u", "\x03", "b"]);
});

test("keys left waiting when the user leaves the pane are never sent by themselves", async () => {
	const id = newId();
	await store(id, "Continue?");
	mount(id);
	await parsed(id);
	type(id, "y");
	registry.detach(id);
	mount(id);
	await parsed(id);
	expect(registry.getSavedCopy(id)?.typed?.data).toBe("y");
	const socket = connect(id);
	socket.attach({ mode: "exact", seq: 100, head: 100 });
	await parsed(id);
	expect(socket.inputs).toEqual([]);
	expect(registry.getUnsentKeys(id)?.keys.data).toBe("y");
	registry.resolveUnsentKeys(id, "discard");
	expect(registry.getUnsentKeys(id)).toBeNull();
	expect(socket.inputs).toEqual([]);
});

test("keys typed on a copy are never sent by themselves after a reanchor, then or later", async () => {
	const id = newId();
	await store(id, "Continue?");
	mount(id);
	await parsed(id);
	type(id, "y\r");
	const socket = connect(id);
	socket.attach({ mode: "reanchor", seq: 900 });
	socket.say({ type: "size", cols: 80, rows: 24 });
	socket.output("\x1b[0m");
	await settle();
	await parsed(id);
	expect(registry.getSavedCopy(id)).toBeNull();
	expect(socket.inputs).toEqual([]);
	expect(registry.getUnsentKeys(id)?.keys.data).toBe("y\r");
	registry.resolveUnsentKeys(id, "discard");

	registry.release(id);
	await savedCopies.load(id);
	mount(id);
	await parsed(id);
	type(id, "y\r");
	const again = connect(id);
	again.attach({ mode: "exact", seq: 904, head: 904 });
	await parsed(id);
	expect(again.seq).toBe("e1:904");
	expect(again.inputs).toEqual([]);
	expect(registry.getUnsentKeys(id)?.keys.data).toBe("y\r");
});

test("keys that look like a terminal's reply wait, and a reply never hides a key", async () => {
	const id = newId();
	await store(id, "Continue?");
	mount(id);
	const socket = connect(id);
	socket.attach({ mode: "exact", seq: 100, head: 200 });
	type(id, "\x1b]");
	type(id, "\x1b[1;9R");
	expect(socket.inputs).toEqual([]);
	expect(registry.getSavedCopy(id)?.typed?.data).toBe("\x1b]\x1b[1;9R");

	const other = newId();
	const open = await live(other, "ready");
	const color = "\x1b]11;rgb:0000/0000/0000\x1b\\";
	registry.getTerminal(other)?.input(color, false);
	type(other, "y\r");
	open.drop();
	expect(open.inputs).toEqual([color, "y\r"]);
	expect(registry.getUnsentKeys(other)?.keys.data).toBe("y\r");
});

test("a terminal opened before a sign-out is never saved after the next sign-in", async () => {
	const id = newId();
	await live(id, "alice");
	savedCopies.setSignedIn(false);
	savedCopies.setSignedIn(true);
	expect(registry.unsavedTerminals()).toEqual([]);
	registry.release(id);
	await settle();
	expect(files.has(id)).toBe(false);
	expect(savedCopies.peek(id)).toBeNull();
});

test("a grid tile never opens on a copy, holds keys or saves one", async () => {
	const id = newId();
	await store(id, "earlier");
	mount(id, { held: false, keepsCopy: false });
	const socket = connect(id);
	expect(socket.seq).toBe("new");
	socket.attach({ mode: "tail", seq: 0, head: 5 }, "ready");
	expect(await text(id)).toBe("ready");
	socket.drop();
	type(id, "y");
	await settle();
	expect(registry.getSavedCopy(id)).toBeNull();
	expect(registry.unsavedTerminals()).toEqual([]);
	registry.release(id);
	await settle();
	expect(files.get(id)?.buffer).toBe("earlier");
});

test("a hidden pane's copy is as old as its last output", async () => {
	const id = newId();
	await live(id, "ready");
	registry.detach(id);
	transportOf(id)._currentAt = SAVED_AT;
	await settle();
	expect(files.get(id)?.currentAt).toBe(SAVED_AT);
});

test("a program's question during the catch-up is answered, not kept", async () => {
	const id = newId();
	await store(id, "old");
	mount(id);
	const socket = connect(id);
	socket.attach({ mode: "reanchor", seq: 900 }, "\r\n\x1b[6n");
	await parsed(id);
	expect(socket.inputs).toEqual(["\x1b[2;1R"]);
	expect(registry.getSavedCopy(id)?.typed).toBeNull();
});

test("a key typed the moment the link drops waits for the replay", async () => {
	const id = newId();
	mount(id, { held: false });
	const socket = connect(id);
	socket.attach({ mode: "tail", seq: 0, head: 8 }, "Run it? ");
	await parsed(id);
	socket.drop();
	type(id, "\r");
	const missed = "\r\nDelete it?";
	socket.attach({ mode: "exact", seq: 8, head: 8 + missed.length }, missed);
	await parsed(id);
	expect(socket.inputs).toEqual([]);
	expect(registry.getUnsentKeys(id)?.keys.data).toBe("\r");
});

test("keys for one field are not sent once the cursor is in another", async () => {
	const id = newId();
	await store(id, "name\r\ncode\x1b[1;5H");
	mount(id);
	await parsed(id);
	type(id, "x");
	const socket = connect(id);
	const missed = "\x1b[2;5H";
	socket.attach({ mode: "exact", seq: 100, head: 100 + missed.length }, missed);
	await parsed(id);
	expect(socket.inputs).toEqual([]);
	expect(registry.getUnsentKeys(id)?.reason).toBe("changed");
});

test("a pane that connects at once still guards its restored contents", async () => {
	const id = newId();
	await store(id, "Continue?");
	mount(id, { held: false });
	const socket = connect(id);
	type(id, "y");
	const missed = "\r\nDelete it?";
	socket.attach({ mode: "exact", seq: 100, head: 100 + missed.length }, missed);
	await parsed(id);
	expect(socket.inputs).toEqual([]);
	expect(registry.getUnsentKeys(id)?.keys.data).toBe("y");
});

test("a live pane whose link stays down becomes a copy, and its keys wait", async () => {
	const id = newId();
	mount(id, { held: false });
	const socket = connect(id);
	socket.attach({ mode: "tail", seq: 0, head: 5 }, "ready");
	await parsed(id);
	socket.drop();
	expect(registry.getSavedCopy(id)).toBeNull();
	await settle();
	expect(registry.getSavedCopy(id)?.phase).toBe("waiting");
	type(id, "l");
	type(id, "s");
	socket.attach({ mode: "exact", seq: 5, head: 5 });
	await parsed(id);
	expect(socket.inputs).toEqual(["ls"]);
	expect(registry.getSavedCopy(id)).toBeNull();
});

test("a link that comes straight back never shows as a copy", async () => {
	const id = newId();
	mount(id, { held: false });
	const socket = connect(id);
	socket.attach({ mode: "tail", seq: 0, head: 5 }, "ready");
	socket.drop();
	socket.attach({ mode: "exact", seq: 5, head: 5 });
	await settle();
	expect(registry.getSavedCopy(id)).toBeNull();
});

test("keys the link may have lost are reported and never sent twice", async () => {
	const id = newId();
	mount(id, { held: false });
	const socket = connect(id);
	socket.attach({ mode: "tail", seq: 0, head: 5 }, "ready");
	let now = Date.now();
	transportOf(id)._now = () => now;
	type(id, "y");
	now += 1_000;
	type(id, "\r");
	// Sent by the host before the Enter could have reached it.
	socket.output("y");
	socket.drop();
	socket.attach({ mode: "exact", seq: 6, head: 6 });
	await parsed(id);
	expect(socket.inputs).toEqual(["y", "\r"]);
	expect(registry.getUnsentKeys(id)).toMatchObject({
		keys: { data: "\r" },
		reason: "in-doubt",
	});
});

test("a password the link may have lost is not shown", async () => {
	const id = newId();
	mount(id, { held: false });
	const socket = connect(id);
	socket.attach({ mode: "tail", seq: 0, head: 9 }, "Password:");
	await parsed(id);
	type(id, "hunter2");
	socket.drop();
	expect(registry.getUnsentKeys(id)?.keys).toMatchObject({
		data: "hunter2",
		secret: true,
	});
});

test("switched off, a lost link looks as it did before copies", async () => {
	registry.setSavedCopies(false);
	try {
		const id = newId();
		mount(id, { held: false });
		const socket = connect(id);
		socket.attach({ mode: "tail", seq: 0, head: 5 }, "ready");
		type(id, "y");
		socket.drop();
		await settle();
		expect(registry.getSavedCopy(id)).toBeNull();
		expect(registry.getUnsentKeys(id)).toBeNull();
	} finally {
		registry.setSavedCopies(true);
	}
});

test("a pane evicted and opened again continues from its own copy", async () => {
	const id = newId();
	mount(id, { held: false });
	const socket = connect(id);
	socket.attach({ mode: "tail", seq: 0, head: 5 }, "ready");
	await parsed(id);
	registry.release(id);
	expect(registry.getTerminal(id)).toBeNull();
	mount(id, { held: false });
	expect(await text(id)).toBe("ready");
	expect(connect(id).seq).toBe("e1:5");
	await settle();
	expect(files.get(id)).toMatchObject({
		buffer: "ready",
		anchor: { epoch: "e1", seq: 5 },
	});
});

async function live(id: string, output: string): Promise<FakeSocket> {
	mount(id, { held: false });
	const socket = connect(id);
	socket.attach({ mode: "tail", seq: 0, head: output.length }, output);
	await parsed(id);
	return socket;
}

test("leaving a pane saves it with its position, unless the user comes straight back", async () => {
	const id = newId();
	await live(id, "ready");
	registry.detach(id);
	mount(id, { held: false });
	await settle();
	expect(files.has(id)).toBe(false);

	registry.detach(id);
	await settle();
	expect(files.get(id)).toMatchObject({
		buffer: "ready",
		anchor: { epoch: "e1", seq: 5 },
	});
});

test("only a live terminal with new output counts as unsaved", async () => {
	const held = newId();
	await store(held, "copy");
	mount(held);
	const id = newId();
	const socket = await live(id, "ready");
	const [first, ...others] = registry.unsavedTerminals();
	expect(others).toEqual([]);
	expect(first).toMatchObject({ isShown: true, isChanged: true, isIdle: true });
	first?.save();
	expect(registry.unsavedTerminals()[0]?.isChanged).toBe(false);
	socket.output("!");
	expect(registry.unsavedTerminals()[0]).toMatchObject({
		isChanged: true,
		isIdle: false,
	});
});

test("an agent's Stop after the last output is saved too", async () => {
	const id = newId();
	await live(id, "ready");
	savedCopies.setOwner(id, "h", "stop-workspace");
	const unsaved = () => registry.unsavedTerminals().find((t) => t.isShown);
	unsaved()?.save();
	const stop = {
		terminalId: id,
		agentSessionId: "s1",
		lastEventType: "Stop",
		lastEventAt: 5,
	};
	savedCopies.setAgents("stop-workspace", [stop], Date.now());
	expect(unsaved()?.isChanged).toBe(true);
	unsaved()?.save();
	savedCopies.setAgents("stop-workspace", [stop], Date.now() + 1);
	expect(unsaved()?.isChanged).toBe(false);
	await settle();
	expect(files.get(id)?.agent).toMatchObject({ lastEventAt: 5, isOver: true });
});

test("a save asked for mid-output holds all of it, with its position", async () => {
	const id = newId();
	const socket = await live(id, "ready");
	socket.output("!");
	const [unsaved] = registry
		.unsavedTerminals()
		.filter(({ isShown }) => isShown);
	expect(unsaved?.isIdle).toBe(false);
	await unsaved?.saveOnceParsed();
	expect(savedCopies.peek(id) ?? files.get(id)).toMatchObject({
		buffer: "ready!",
		anchor: { epoch: "e1", seq: 6 },
	});
});

test("a terminal ended right after the user leaves it is not saved again", async () => {
	const id = newId();
	await live(id, "ready");
	registry.detach(id);
	registry.dispose(id);
	await settle();
	expect(files.has(id)).toBe(false);
	expect(savedCopies.peek(id)).toBeNull();
});

test("a first open saves nothing until its history has come", async () => {
	const id = newId();
	mount(id, { held: false });
	const socket = connect(id);
	const save = async () => {
		await parsed(id);
		for (const { isChanged, save } of registry.unsavedTerminals()) {
			if (isChanged) save();
		}
	};
	socket.output("\x1b[?2004h");
	await save();
	expect(files.has(id)).toBe(false);

	socket.attach({ mode: "tail", seq: 0, head: 10 }, "early");
	await save();
	expect(files.has(id)).toBe(false);

	socket.output(" late");
	await save();
	expect(files.get(id)?.buffer).toContain("early late");
	expect(files.get(id)?.anchor).toEqual({ epoch: "e1", seq: 10 });
});

test.each([
	["blank lines", "\r\n".repeat(40)],
	["a program's empty screen", "\x1b[?1049h"],
])("history behind %s is still saved", async (_, blank) => {
	const id = newId();
	mount(id, { held: false });
	const output = `history${blank}`;
	connect(id).attach({ mode: "tail", seq: 0, head: output.length }, output);
	await parsed(id);
	registry.release(id);
	expect(files.get(id)?.buffer).toContain("history");
});

const CLEAR = "\x1b[H\x1b[2J\x1b[3J";

test("a program's clear replaces the copy saved before it", async () => {
	const id = newId();
	const socket = await live(id, "secret");
	for (const { save } of registry.unsavedTerminals()) save();
	await settle();
	expect(files.get(id)?.buffer).toBe("secret");
	socket.output(CLEAR);
	await parsed(id);
	registry.release(id);
	await settle();
	expect(files.get(id)?.buffer).toBe("");
});

test("a history that ends cleared replaces a file that was never loaded", async () => {
	const id = newId();
	await store(id, "older");
	savedCopies.release(id);
	await live(id, `secret${CLEAR}`);
	registry.release(id);
	await settle();
	expect(files.get(id)?.buffer).toBe("");
});

test.each([
	["exact", 5],
	["reanchor", 10],
] as const)("a link lost mid-history saves nothing until the %s attach has output", async (mode, seq) => {
	// A lost link that lasts puts the copy up, which saves nothing either.
	Object.assign(registry, { linkLostMs: 60_000 });
	const id = newId();
	mount(id, { held: false });
	const socket = connect(id);
	const save = async () => {
		await parsed(id);
		for (const { save } of registry.unsavedTerminals()) save();
		await Promise.resolve();
	};
	socket.attach({ mode: "tail", seq: 0, head: 10 }, "early");
	socket.drop();
	await save();
	socket.attach({ mode, seq, head: 10 });
	await save();
	expect(files.has(id)).toBe(false);
	socket.output(" late");
	await save();
	expect(files.get(id)?.buffer).toBe("early late");
});

test("a later replay cut short still saves what the terminal held", async () => {
	const id = newId();
	const socket = await live(id, "ready");
	socket.drop();
	socket.attach({ mode: "exact", seq: 5, head: 50 });
	registry.release(id);
	await settle();
	expect(files.get(id)?.buffer).toBe("ready");
});

test("a second pane isn't filled from one still waiting for its history", async () => {
	const id = newId();
	mount(id, { held: false });
	const socket = connect(id);
	socket.attach({ mode: "tail", seq: 0, head: 10 });
	socket.output("\x1b[?2004h");
	await parsed(id);
	registry.mount(
		id,
		document.createElement("div"),
		getDefaultTerminalAppearance(),
		"second",
	);
	const { runtime } = (
		registry as unknown as {
			getEntry(
				id: string,
				instance: string,
			): { runtime: { initialContent: string } };
		}
	).getEntry(id, "second");
	expect(runtime.initialContent).toBe("none");
});

test("a pane left before anything came keeps the earlier copy", async () => {
	const id = newId();
	await store(id, "earlier");
	savedCopies.release(id);
	mount(id, { held: false });
	registry.detach(id);
	await settle();
	expect(files.get(id)?.buffer).toBe("earlier");
});

test("Return the user presses is told, not a new line or the terminal's own reply", async () => {
	const id = newId();
	let pressed = 0;
	const stop = registry.onReturn(id, () => pressed++);
	mount(id);
	connect(id).attach({ mode: "tail", seq: 0 });
	const terminal = registry.getTerminal(id);
	terminal?.input("yes", true);
	terminal?.input("\x1b\r", true);
	terminal?.input("\r", false);
	expect(pressed).toBe(0);
	terminal?.input("\r", true);
	expect(pressed).toBe(1);
	stop();
	terminal?.input("\r", true);
	expect(pressed).toBe(1);
});

test("a message box takes the waiting keys, and those after it", async () => {
	const id = newId();
	await store(id, "Done. Next?");
	mount(id);
	await parsed(id);
	type(id, "why");
	expect(registry.takeTypedKeys(id)?.data).toBe("why");
	expect(registry.getSavedCopy(id)?.typed).toBeNull();
	expect(registry.takeTypedKeys(id)).toBeNull();

	registry.setKeepsNoKeys(id, true);
	type(id, "\x1b");
	expect(registry.getSavedCopy(id)?.typed).toBeNull();
	registry.setKeepsNoKeys(id, false);
	type(id, "y");
	const socket = connect(id);
	socket.attach({ mode: "exact", seq: 100, head: 100 });
	await parsed(id);
	expect(socket.inputs).toEqual(["y"]);
});
