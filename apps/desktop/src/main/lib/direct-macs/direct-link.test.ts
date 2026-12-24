import { describe, expect, test } from "bun:test";
import {
	DirectLink,
	type DirectLinkDeps,
	type FarManifest,
	type LinkSession,
} from "./direct-link";

const MANIFEST: FarManifest = {
	pid: 7,
	endpoint: "http://127.0.0.1:48035",
	authToken: "secret-one",
	organizationId: "org",
};

function setup(overrides: Partial<{ pid: number; hostId: string }> = {}) {
	let now = 1_000_000;
	let timers: { at: number; run: () => void }[] = [];
	const far = {
		manifest: { ...MANIFEST },
		pid: overrides.pid ?? 7,
		hostId: overrides.hostId ?? "mac",
		answersPing: true,
		answersHealth: true,
		answersManifest: true,
		inUse: false,
		secretsSent: [] as string[],
		sessions: [] as (LinkSession & { killed: boolean; die(): void })[],
	};
	const never = () => new Promise<never>(() => {});
	const deps: DirectLinkDeps = {
		machineId: "mac",
		now: () => now,
		random: () => 0.5,
		inUse: () => far.inUse,
		schedule(ms, run) {
			const timer = { at: now + ms, run };
			timers.push(timer);
			return () => {
				timers = timers.filter((t) => t !== timer);
			};
		},
		openSession() {
			let die = () => {};
			const session = {
				killed: false,
				exited: new Promise<string>((resolve) => {
					die = () => resolve("ssh ended");
				}),
				die: () => die(),
				ping: () => (far.answersPing ? Promise.resolve() : never()),
				readManifest: () =>
					far.answersManifest
						? Promise.resolve({ ...far.manifest })
						: Promise.reject(new Error("unreadable")),
				forward: () => Promise.resolve("/tmp/h1"),
				kill() {
					session.killed = true;
				},
			};
			far.sessions.push(session);
			return session;
		},
		probe: {
			pid: () => (far.answersHealth ? Promise.resolve(far.pid) : never()),
			hostId(_socket, secret) {
				far.secretsSent.push(secret);
				return Promise.resolve(far.hostId);
			},
		},
	};
	const link = new DirectLink(deps);
	const settle = async () => {
		for (let i = 0; i < 40; i++) await Promise.resolve();
	};
	return {
		link,
		far,
		settle,
		/** Runs timers in order; `sleep` jumps the clock without running any. */
		async pass(ms: number) {
			const until = now + ms;
			for (;;) {
				await settle();
				const next = timers
					.filter((t) => t.at <= until)
					.sort((a, b) => a.at - b.at)[0];
				if (!next) break;
				timers = timers.filter((t) => t !== next);
				now = Math.max(now, next.at);
				next.run();
			}
			now = until;
			await settle();
		},
		sleep(ms: number) {
			now += ms;
		},
	};
}

async function up(overrides?: Parameters<typeof setup>[0]) {
	const rig = setup(overrides);
	rig.link.want();
	await rig.settle();
	return rig;
}

describe("DirectLink", () => {
	test("goes up once the manifest, pid and host id match", async () => {
		const { link } = await up();
		expect(link.state).toBe("up");
		expect(link.current()).toEqual({
			socketPath: "/tmp/h1",
			secret: "secret-one",
		});
	});

	test("sends no secret when another process answers", async () => {
		const { link, far } = await up({ pid: 99 });
		expect(link.state).toBe("down");
		expect(link.current()).toBeNull();
		expect(far.secretsSent).toEqual([]);
	});

	test("never retries an ssh name that reaches a different Mac", async () => {
		const rig = await up({ hostId: "another" });
		expect(rig.link.state).toBe("off");
		rig.link.want();
		await rig.pass(3_600_000);
		expect(rig.far.sessions).toHaveLength(1);
		expect(rig.far.sessions[0]?.killed).toBe(true);
	});

	test("does nothing until someone wants the Mac", async () => {
		const rig = setup();
		rig.link.nudge();
		await rig.pass(600_000);
		expect(rig.far.sessions).toHaveLength(0);
	});

	test("one missed heartbeat sends new work to the relay, and an answer brings it back", async () => {
		const rig = await up();
		rig.far.answersPing = false;
		await rig.pass(8_001);
		expect(rig.link.state).toBe("suspect");
		expect(rig.link.current()).toBeNull();
		await rig.pass(6_001);
		expect(rig.link.state).toBe("down");

		const again = await up();
		again.link.suspect("a request failed");
		expect(again.link.current()).toBeNull();
		await again.settle();
		expect(again.link.state).toBe("up");
		expect(again.far.sessions).toHaveLength(1);
	});

	test("a heartbeat alone doesn't restore a host that never answers", async () => {
		const rig = await up();
		rig.far.answersHealth = false;
		rig.link.suspect("no answer");
		await rig.pass(6_001);
		expect(rig.link.state).toBe("down");
	});

	test("the first request after a sleep doesn't use the link", async () => {
		const rig = await up();
		rig.sleep(3_600_000);
		expect(rig.link.current()).toBeNull();
		expect(rig.link.state).toBe("suspect");
	});

	test("a host that restarts with a new secret is found by the next heartbeat", async () => {
		const rig = await up();
		rig.far.pid = 8;
		rig.far.manifest = { ...MANIFEST, pid: 8, authToken: "secret-two" };
		await rig.pass(5_001);
		expect(rig.link.current()?.secret).toBe("secret-two");
		expect(rig.far.sessions).toHaveLength(1);
	});

	test("an unreadable manifest alone doesn't doubt the link", async () => {
		const rig = await up();
		rig.far.answersManifest = false;
		await rig.pass(30_000);
		expect(rig.link.state).toBe("up");
		expect(rig.link.current()?.secret).toBe("secret-one");
	});

	test("waking skips an ordinary backoff, but not the ten-minute hold", async () => {
		const rig = await up();
		const drop = async () => {
			rig.far.sessions.at(-1)?.die();
			await rig.settle();
			expect(rig.link.state).toBe("down");
			rig.link.want();
		};
		await drop();
		rig.link.nudge();
		await rig.settle();
		expect(rig.link.state).toBe("up");
		await drop();
		await rig.pass(20_000);
		expect(rig.link.state).toBe("up");
		await drop();
		const before = rig.far.sessions.length;
		await rig.pass(30_000);
		rig.link.want();
		rig.link.nudge();
		await rig.settle();
		expect(rig.link.state).toBe("down");
		expect(rig.far.sessions).toHaveLength(before);
		await rig.pass(9 * 60_000);
		rig.link.want();
		await rig.pass(31_000);
		expect(rig.link.state).toBe("up");
	});

	test("backs off between failures and stops when nobody asks", async () => {
		const rig = await up();
		rig.far.sessions[0]?.die();
		await rig.settle();
		expect(rig.link.state).toBe("down");
		rig.link.want();
		await rig.settle();
		expect(rig.far.sessions).toHaveLength(1);
		await rig.pass(2_001);
		expect(rig.far.sessions).toHaveLength(2);
		expect(rig.link.state).toBe("up");
	});

	test("three drops in ten minutes hold the Mac on the relay for ten", async () => {
		const rig = await up();
		for (let i = 0; i < 3; i++) {
			rig.far.sessions.at(-1)?.die();
			await rig.settle();
			if (i < 2) {
				rig.link.want();
				await rig.pass(20_000);
				expect(rig.link.state).toBe("up");
			}
		}
		rig.link.want();
		await rig.pass(9 * 60_000);
		rig.link.want();
		await rig.settle();
		expect(rig.link.state).toBe("down");
		await rig.pass(61_000);
		expect(rig.link.state).toBe("up");
	});

	test("an unused link closes, and a quiet open terminal keeps it", async () => {
		const rig = await up();
		rig.far.inUse = true;
		await rig.pass(20 * 60_000);
		expect(rig.link.state).toBe("up");
		rig.far.inUse = false;
		await rig.pass(10_000);
		expect(rig.link.state).toBe("off");
		expect(rig.far.sessions[0]?.killed).toBe(true);
	});

	test("stopping while connecting leaves no ssh behind", async () => {
		const rig = setup();
		rig.far.answersPing = false;
		rig.link.want();
		rig.link.stop("signed out");
		await rig.pass(60_000);
		expect(rig.link.state).toBe("off");
		expect(rig.far.sessions).toHaveLength(1);
		expect(rig.far.sessions[0]?.killed).toBe(true);
	});
});
