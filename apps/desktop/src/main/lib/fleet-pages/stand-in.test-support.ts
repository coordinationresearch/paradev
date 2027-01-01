import { afterEach, beforeEach, setDefaultTimeout } from "bun:test";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FleetPages, type FleetPagesOptions } from "./fleet-pages";

export const PAGE = `fp-${"a".repeat(32)}`;
export const OTHER_PAGE = `fp-${"b".repeat(32)}`;
export const WORKSPACE = "demo-workspace";
export const ORIGIN = "http://127.0.0.1:49152";
export const publish = (n: number) => `pub-${String(n).padStart(32, "0")}`;
export const publishUrl = (n: number) =>
	`${ORIGIN}/publishes/${publish(n)}/~invented/`;
export const versionUrl = (n: number) => `${ORIGIN}/versions/${n}/~invented/`;

export const row = (latest: number | null, page = PAGE) => ({
	page,
	binding: `paradev:${WORKSPACE}`,
	title: "Invented page",
	latest,
	updated_at: latest ? "2026-12-23T12:00:04Z" : null,
});
export const historyOf = (
	latest: number,
	queued: number[] = [],
	page = PAGE,
) => ({
	contract: 1,
	ok: true,
	page: row(latest || null, page),
	revisions: Array.from({ length: latest }, (_, i) => ({
		revision: i + 1,
		publish: publish(i + 1),
		title: `Invented version ${i + 1}`,
		committed_at: "2026-12-23T12:00:04Z",
	})),
	queued: queued.map((n) => ({
		publish: publish(n),
		title: `Invented publish ${n}`,
		queued_at: "2026-12-23T12:00:10Z",
	})),
});
export const readiness = (service: object = {}) => ({
	contract: 1,
	ok: true,
	service: {
		role: "replica",
		enabled: true,
		confirmed_at: "2026-12-23T12:00:00Z",
		age: 42,
		...service,
	},
});
export const receipt = (view: object) => ({
	contract: 1,
	ok: true,
	view: {
		page: PAGE,
		revision: 1,
		publish: publish(1),
		state: "committed",
		current: true,
		url: versionUrl(1),
		latest_url: `${ORIGIN}/latest/~invented/`,
		...view,
	},
});
/** The receipt of a publish with no number yet. */
export const queuedReceipt = (n: number) =>
	receipt({
		revision: null,
		publish: publish(n),
		state: "queued",
		url: publishUrl(n),
	});
/** What the page has saved, as `state` answers. */
export const saved = (values: Record<string, unknown>, state: object = {}) => ({
	contract: 1,
	ok: true,
	writable: true,
	waiting: false,
	unsent: 0,
	values: Object.entries(values).map(([key, value], i) => ({
		key,
		value,
		n: i + 1,
		revision: 2,
		by: "Studio32",
		at: "2026-12-29T12:00:00Z",
	})),
	...state,
});
export const refusal = (code: string) => ({
	contract: 1,
	ok: false,
	error: { code, message: "/Users/me/secret", retry: false },
});

/** Each answer is a real process, and a busy Mac starts one slowly. */
setDefaultTimeout(30_000);

/**
 * The per-call commands, and `serve` for a service that has it. It starts no
 * other program, since a busy Mac takes a second over each.
 */
const COMMAND = `#!/bin/sh
dir=\${0%/*} args=
for arg; do args="$args,\\"$arg\\""; done
printf '[%s]\\n' "\${args#,}" >> "$dir/calls.jsonl"
if [ "$3" = serve ]; then
	[ -f "$dir/serve.py" ] || exit 2
	exec /usr/bin/python3 -ISB "$dir/serve.py"
fi
key=$3
[ "$3" = open ] && key="open $6"
[ -f "$dir/answers/$key" ] || exit 2
[ -f "$dir/answers/wait $key" ] && read -r wait < "$dir/answers/wait $key" && sleep "$wait"
IFS= read -r answer < "$dir/answers/$key"
printf '%s\\n' "$answer"
[ "$3" = open ] && exec sleep 600
exit 0
`;

/** The `serve` contract, over the same answers. */
const SERVE = String.raw`
import json, os, sys, threading, time
DIR = os.path.dirname(os.path.abspath(__file__))
lock, views, draining = threading.Lock(), set(), threading.Event()

def file(name):
    try:
        with open(os.path.join(DIR, "answers", name)) as f:
            return json.load(f)
    except FileNotFoundError:
        return None

def refuse(code):
    return {"contract": 1, "ok": False, "error": {"code": code}}

def say(message):
    os.write(1, (json.dumps(message) + "\n").encode())

def open_page(asked, history):
    number, publish = asked.get("revision"), asked.get("publish")
    if draining.is_set():
        return refuse("busy")
    if not publish:
        number = number or history["page"]["latest"]
    if number and number not in [r["revision"] for r in history["revisions"]]:
        return refuse("not-found")
    opened = file("open %s" % (number or publish or history["queued"][-1]["publish"])) or refuse("internal")
    if opened["ok"]:
        if asked.get("scripts") == 1 and file("scripts"):
            opened["view"]["scripts"] = True
        opened["view_id"] = os.urandom(8).hex()
        views.add(opened["view_id"])
    return opened

def reply(asked):
    op = asked["op"]
    if op == "drain":
        draining.set()
        return {"contract": 1, "ok": True}
    if op == "release":
        views.discard(asked["view_id"])
        return {"contract": 1, "ok": True}
    if op.startswith("state"):
        if not file("scripts"):
            return refuse("bad-request")
        return (file(op) or refuse("unavailable")) if asked["view_id"] in views else refuse("revoked")
    if op == "sync":
        return file("sync") or refuse("internal")
    service, history = file("readiness"), file("history")
    if op == "status" or not service["ok"]:
        return service
    if op == "list":
        return {**service, **file("list")}
    if not history["ok"]:
        return history
    if [history["page"]["page"], history["page"]["binding"]] != [asked["page"], asked["binding"]]:
        return refuse("not-found")
    return {**service, **history, **(open_page(asked, history) if op == "open" else {})}

def answer(asked):
    op, number = asked["op"], asked.pop("id")
    time.sleep(file("wait %s" % ("open %s" % asked.get("revision") if op == "open" else op)) or 0)
    with lock:
        say({"id": number, **reply(asked)})
        if draining.is_set() and not views:
            os._exit(0)

if file("dies hello"):
    os._exit(1)
if file("first hangs hello"):
    os.remove(os.path.join(DIR, "answers", "first hangs hello"))
    sys.stdin.read()
say(file("hello") or {"contract": 1, "ok": True, "serve": 1})
for line in sys.stdin:
    asked = json.loads(line)
    with open(os.path.join(DIR, "calls.jsonl"), "a") as f:
        f.write(json.dumps({"pid": os.getpid(), **{k: v for k, v in asked.items() if k != "id"}}) + "\n")
    if file("dies " + asked["op"]):
        os._exit(1)
    if not file("hangs " + asked["op"]):
        threading.Thread(target=answer, args=(asked,), daemon=True).start()
os._exit(0)
`;

export type Path = "calls" | "serve";
export const PATHS: Path[] = ["calls", "serve"];

interface Served {
	pid: number;
	op: string;
	page?: string;
	binding?: string;
	revision?: number;
	publish?: string;
	ancestor?: string;
	view_id?: string;
	scripts?: number;
	key?: string;
	value?: unknown;
	remove?: boolean;
	values?: Record<string, unknown>;
}

/** One service, its settings file and the pages that use it. */
export class StandIn {
	readonly dir = mkdtempSync(join(tmpdir(), "fleet-pages-"));
	readonly command = join(this.dir, "service");
	readonly settingsPath = join(this.dir, "settings.json");
	readonly logged: string[] = [];
	clock = 1_000_000;
	private deploys = 0;
	private readonly made: { stopAll(): void }[] = [];

	constructor(path: Path) {
		mkdirSync(join(this.dir, "answers"));
		writeFileSync(this.command, COMMAND);
		chmodSync(this.command, 0o755);
		if (path === "serve") this.addServe();
		this.settings({ enabled: true });
		this.answerWith({
			readiness: readiness(),
			history: historyOf(2),
			list: { contract: 1, ok: true, pages: [row(2)] },
			"open 1": receipt({}),
			"open 2": receipt({
				revision: 2,
				publish: publish(2),
				url: versionUrl(2),
			}),
		});
	}

	pages(options: FleetPagesOptions = {}): FleetPages {
		const pages = new FleetPages({
			command: this.command,
			settingsPath: this.settingsPath,
			now: () => this.clock,
			log: (line) => this.logged.push(line),
			restartMs: 1,
			...options,
		});
		this.made.push(pages);
		return pages;
	}

	addServe(): void {
		writeFileSync(join(this.dir, "serve.py"), SERVE);
	}

	/** What a deploy does to the command file. */
	redeploy(): void {
		this.deploys += 1;
		utimesSync(this.command, this.deploys, this.deploys);
	}

	answerWith(answers: Record<string, unknown>): void {
		for (const [key, value] of Object.entries(answers)) {
			const path = join(this.dir, "answers", key);
			if (value === undefined) rmSync(path, { force: true });
			else writeFileSync(path, `${JSON.stringify(value)}\n`);
		}
	}

	/** Whether a process has read an answer that only the first one gets. */
	isTaken(key: string): boolean {
		return !existsSync(join(this.dir, "answers", key));
	}

	settings(value: unknown): void {
		writeFileSync(this.settingsPath, JSON.stringify(value));
	}

	/** Each process it started, by its arguments. */
	commands(): string[][] {
		return this.lines().filter((line) => Array.isArray(line));
	}

	/** Each line `serve` was sent. */
	served(op?: string): Served[] {
		return this.lines().filter(
			(line): line is Served =>
				!Array.isArray(line) && (op === undefined || line.op === op),
		);
	}

	/** How often it was asked, either way. */
	asked(op: string): number {
		const commands = this.commands().filter((args) => args[2] === op);
		return commands.length + this.served(op).length;
	}

	remove(): void {
		for (const pages of this.made) pages.stopAll();
		rmSync(this.dir, { recursive: true, force: true });
	}

	private lines(): (string[] | Served)[] {
		return readFileSync(join(this.dir, "calls.jsonl"), {
			encoding: "utf8",
			flag: "a+",
		})
			.split("\n")
			.filter(Boolean)
			.map((line) => JSON.parse(line));
	}
}

/** A new one for each test. */
export function useStandIn(path: Path): () => StandIn {
	let standIn: StandIn;
	beforeEach(() => {
		standIn = new StandIn(path);
	});
	afterEach(() => standIn.remove());
	return () => standIn;
}

/** Waits for another process, which nothing here can hear from. */
export async function until(isTrue: () => boolean): Promise<void> {
	while (!isTrue()) await Bun.sleep(5);
}
