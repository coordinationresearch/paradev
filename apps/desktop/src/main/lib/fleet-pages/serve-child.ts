import { type ChildProcess, spawn } from "node:child_process";
import { readHello, readServed, type ServiceAnswer } from "./contract";

const MAX_LINE = 8 * 1024 * 1024;

export type ServeOp =
	| "status"
	| "list"
	| "read"
	| "open"
	| "release"
	| "sync"
	| "drain"
	| "state"
	| "state-set"
	| "state-send";

/** The network can hold these up, so a late answer doesn't mean a hung process. */
const MAY_BE_SLOW = new Set<ServeOp>([
	"sync",
	"state",
	"state-set",
	"state-send",
]);

/** `unsupported`: this service has no `serve`, or one this app can't speak to. */
export type ServeEnd = "unsupported" | "died";

export interface ServeChildOptions {
	command: string;
	instance: string;
	env: Record<string, string>;
	startMs: number;
	onEnd: (child: ServeChild, why: ServeEnd) => void;
}

/** One `fleetpages-service serve`, from its start to its end. */
export class ServeChild {
	readonly instance: string;
	/** Whether it said hello; false once it ended without one. */
	readonly started: Promise<boolean>;
	isReady = false;
	hasEnded = false;
	private readonly process: ChildProcess;
	private readonly waiting = new Map<
		number,
		(answer: ServiceAnswer | null) => void
	>();
	private readonly settleStart: (isReady: boolean) => void;
	private readonly startTimer: ReturnType<typeof setTimeout>;
	private readonly onEnd: ServeChildOptions["onEnd"];
	private chunks: string[] = [];
	private held = 0;
	private lastId = 0;

	constructor({ command, instance, env, startMs, onEnd }: ServeChildOptions) {
		this.instance = instance;
		this.onEnd = onEnd;
		const { promise, resolve } = Promise.withResolvers<boolean>();
		this.started = promise;
		this.settleStart = resolve;
		this.startTimer = setTimeout(() => this.end("died"), startMs);
		this.process = spawn(command, ["--instance", instance, "serve"], {
			env,
			stdio: ["pipe", "pipe", "ignore"],
		});
		this.process.once("error", (error: NodeJS.ErrnoException) =>
			this.end(error.code === "ENOENT" ? "unsupported" : "died"),
		);
		this.process.once("exit", (code) =>
			this.end(code === 2 && !this.isReady ? "unsupported" : "died"),
		);
		// Its exit says the same, and an unheard error would end the app.
		this.process.stdin?.on("error", () => {});
		this.process.stdout?.setEncoding("utf8");
		this.process.stdout?.on("data", (chunk: string) => this.take(chunk));
	}

	/** Null when it ended before it answered. */
	ask(
		op: ServeOp,
		fields: Record<string, unknown>,
		timeoutMs: number,
	): Promise<ServiceAnswer | null> {
		if (this.hasEnded) return Promise.resolve(null);
		const id = this.send(op, fields);
		return new Promise((resolve) => {
			const timer = setTimeout(() => {
				this.waiting.delete(id);
				resolve({ ok: false, code: "internal" });
				if (!MAY_BE_SLOW.has(op)) this.end("died");
			}, timeoutMs);
			this.waiting.set(id, (answer) => {
				clearTimeout(timer);
				resolve(answer);
			});
		});
	}

	/** It takes no new page, and ends once its last one is released. */
	drain(): void {
		if (!this.hasEnded) this.send("drain", {});
	}

	kill(): void {
		this.end("died");
	}

	private send(op: ServeOp, fields: Record<string, unknown>): number {
		const id = ++this.lastId;
		this.process.stdin?.write(`${JSON.stringify({ id, op, ...fields })}\n`);
		return id;
	}

	private take(chunk: string): void {
		const lines = chunk.split("\n");
		const rest = lines.pop() ?? "";
		for (const line of lines) {
			if (this.hasEnded) return;
			this.chunks.push(line);
			const whole = this.chunks.join("");
			this.chunks = [];
			this.held = 0;
			this.read(whole);
		}
		if (!rest) return;
		this.chunks.push(rest);
		this.held += rest.length;
		if (this.held > MAX_LINE) this.end("died");
	}

	private read(line: string): void {
		if (!this.isReady) {
			const hello = readHello(line);
			if (hello !== "ready") {
				this.end(hello);
				return;
			}
			clearTimeout(this.startTimer);
			this.isReady = true;
			this.settleStart(true);
			return;
		}
		const served = readServed(line);
		if (!served) {
			this.end("died");
			return;
		}
		const settle = this.waiting.get(served.id);
		this.waiting.delete(served.id);
		settle?.(served.answer);
	}

	private end(why: ServeEnd): void {
		if (this.hasEnded) return;
		this.hasEnded = true;
		this.isReady = false;
		clearTimeout(this.startTimer);
		// A hung process may not hear anything gentler.
		this.process.kill("SIGKILL");
		this.onEnd(this, why);
		this.settleStart(false);
		for (const settle of this.waiting.values()) settle(null);
		this.waiting.clear();
	}
}
