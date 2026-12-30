import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { askFleetLaunch, fleetLaunchRequest } from "./fleet-launch";

const ROUTE = { op: "route", from: "here", project: null } as const;
const SHOTS = { op: "shots" as const, skip: [] };
const MAC = {
	hostId: "there",
	label: "There",
	from: "here",
	fromLabel: "Here",
	why: "over-cap",
};

const servers: Server[] = [];
afterEach(() => {
	for (const server of servers.splice(0)) server.close();
});

/** A launcher in a temp folder that answers every line with `reply`, or never. */
async function launcher(reply: string | null) {
	const folder = mkdtempSync(join(tmpdir(), "fleet-launch-"));
	const attachments = join(folder, "attachments");
	mkdirSync(attachments);
	const asked: unknown[] = [];
	const server = createServer((socket) => {
		socket.on("error", () => {});
		socket.on("data", (line) => {
			asked.push(JSON.parse(String(line)));
			if (reply !== null) socket.end(`${reply}\n`);
		});
	});
	servers.push(server);
	const socket = join(folder, "rules.sock");
	await new Promise<void>((resolve) => server.listen(socket, resolve));
	return { folder, attachments, asked, socket, timeoutMs: 1000 };
}

test("a missing socket answers null at once", async () => {
	const socket = join(tmpdir(), "fleet-launch-missing.sock");
	const answer = askFleetLaunch(ROUTE, { socket, timeoutMs: 60_000 });
	expect(await answer).toBeNull();
});

test("a reply after the timeout answers null", async () => {
	const { socket } = await launcher(null);
	expect(await askFleetLaunch(ROUTE, { socket, timeoutMs: 20 })).toBeNull();
});

test("a route reply comes back with the ops the launcher answers", async () => {
	const at = await launcher(
		JSON.stringify({ v: 1, ok: true, can: ["route"], mac: MAC, later: 2 }),
	);
	expect(await askFleetLaunch(ROUTE, at)).toEqual({
		op: "route",
		can: ["route"],
		mac: MAC,
	});
	expect(at.asked).toEqual([{ v: 1, ...ROUTE }]);
});

test.each([
	JSON.stringify({ v: 2, ok: true, can: ["route"], mac: MAC }),
	JSON.stringify({ v: 1, ok: false, error: "op" }),
	"not json",
])("a reply with another version or ok false answers null: %s", async (line) => {
	expect(await askFleetLaunch(ROUTE, await launcher(line))).toBeNull();
});

function offer(...paths: string[]) {
	return JSON.stringify({
		v: 1,
		ok: true,
		shots: paths.map((path) => ({
			name: "Shot.png",
			path,
			app: "Browser",
			bundleId: "com.example.browser",
		})),
	});
}

test("a screenshot outside the launcher's attachments folder is dropped", async () => {
	const outside = join(mkdtempSync(join(tmpdir(), "fleet-launch-")), "a.png");
	writeFileSync(outside, "private");
	const { attachments } = await launcher(null);
	const link = join(attachments, "link.png");
	symlinkSync(outside, link);
	const { socket } = await launcher(
		offer(outside, link, join(attachments, "../../a.png"), `${attachments}x`),
	);
	expect(
		await askFleetLaunch(SHOTS, { socket, attachments, timeoutMs: 1000 }),
	).toEqual({ op: "shots", shots: [] });
});

test("a screenshot's bytes come back with its name and app", async () => {
	const { attachments } = await launcher(null);
	const path = join(attachments, "Shot.png");
	writeFileSync(path, "png bytes");
	const { socket } = await launcher(offer(path));
	expect(
		await askFleetLaunch(SHOTS, { socket, attachments, timeoutMs: 1000 }),
	).toEqual({
		op: "shots",
		shots: [
			{
				name: "Shot.png",
				app: "Browser",
				bundleId: "com.example.browser",
				type: "image/png",
				data: Buffer.from("png bytes").toString("base64"),
			},
		],
	});
});

test("a guess comes back with how sure the launcher is", async () => {
	const guess = {
		project: { id: "planner", name: "Planner" },
		sure: true,
		source: "model",
	};
	const at = await launcher(
		JSON.stringify({ v: 1, ok: true, scratch: false, ...guess }),
	);
	const request = { op: "guess" as const, prompt: "ring twice", shots: [] };
	expect(await askFleetLaunch(request, at)).toEqual({ op: "guess", ...guess });
	expect(at.asked).toEqual([{ v: 1, ...request }]);
});

test("a ranking comes back best first", async () => {
	const projects = [
		{ id: "planner", name: "Planner" },
		{ id: "site", name: "Site" },
	];
	const at = await launcher(JSON.stringify({ v: 1, ok: true, projects }));
	const request = { op: "rank" as const, prompt: "ring twice" };
	expect(await askFleetLaunch(request, at)).toEqual({ op: "rank", projects });
	expect(at.asked).toEqual([{ v: 1, ...request }]);
});

test("opening an action says whether the launcher opened it", async () => {
	const at = await launcher(JSON.stringify({ v: 1, ok: true, opened: false }));
	const request = {
		op: "open-action" as const,
		hostId: "here",
		workspace: "w1",
		id: "7",
	};
	expect(await askFleetLaunch(request, at)).toEqual({
		op: "open-action",
		opened: false,
	});
	expect(at.asked).toEqual([{ v: 1, ...request }]);
});

const TAKE = {
	op: "answer" as const,
	action: "take" as const,
	hostId: "there",
	workspace: "w1",
	terminal: "t1",
	id: "q1",
	hash: "a1",
};

test("Take is asked for once, with the question's place, id and hash", async () => {
	const at = await launcher(JSON.stringify({ v: 1, ok: true, sent: true }));
	expect(await askFleetLaunch(TAKE, at)).toEqual({
		op: "answer",
		sent: true,
		why: null,
		uncertain: false,
	});
	expect(at.asked).toEqual([{ v: 1, ...TAKE }]);
});

test("a suggested answer goes with its set, place and words", async () => {
	const press = {
		...TAKE,
		action: "suggested" as const,
		set: "s1",
		n: 2,
		text: "Yes, and the red one",
		edited: false,
	};
	const at = await launcher(JSON.stringify({ v: 1, ok: true, sent: true }));
	expect(await askFleetLaunch(press, at)).toMatchObject({ sent: true });
	expect(at.asked).toEqual([{ v: 1, ...press }]);
	expect(fleetLaunchRequest.parse(press)).toEqual(press);
	for (const wrong of [
		{ set: undefined },
		{ n: 4 },
		{ text: undefined },
		{ edited: undefined },
		{ action: "other" },
	]) {
		expect(fleetLaunchRequest.safeParse({ ...press, ...wrong }).success).toBe(
			false,
		);
	}
	// A launcher from before them refuses the action.
	const old = await launcher(JSON.stringify({ v: 1, ok: false, error: "op" }));
	expect(await askFleetLaunch(press, old)).toBeNull();
});

test("a refused Take says why", async () => {
	const why = "The question changed";
	const at = await launcher(
		JSON.stringify({ v: 1, ok: true, sent: false, why }),
	);
	expect(await askFleetLaunch(TAKE, at)).toEqual({
		op: "answer",
		sent: false,
		why,
		uncertain: false,
	});
});

test.each([
	JSON.stringify({ v: 1, ok: true, sent: false, uncertain: true }),
	"not json",
	JSON.stringify({ v: 2, ok: true }),
	null,
])("a Take the launcher read may have arrived: %s", async (reply) => {
	const at = { ...(await launcher(reply)), timeoutMs: reply ? 1000 : 20 };
	expect(await askFleetLaunch(TAKE, at)).toEqual({
		op: "answer",
		sent: false,
		why: null,
		uncertain: true,
	});
});

test("a Take nobody read, or an old launcher's refusal, sent nothing", async () => {
	const socket = join(tmpdir(), "fleet-launch-missing.sock");
	expect(await askFleetLaunch(TAKE, { socket })).toBeNull();
	const old = await launcher(JSON.stringify({ v: 1, ok: false, error: "op" }));
	expect(await askFleetLaunch(TAKE, old)).toBeNull();
});

const HASH = "a".repeat(64);
const ITEM = { hostId: "h1", workspace: "w1", id: "7" };
const YES = { op: "open-send" as const, ...ITEM, words: HASH };

test.each([
	"sent",
	"sending",
	"changed",
	"refused",
	"unsure",
	"already",
] as const)("a yes to words asks once and says %s", async (result) => {
	const at = await launcher(JSON.stringify({ ok: true, result }));
	expect(await askFleetLaunch(YES, at)).toEqual({ op: "open-send", result });
	expect(at.asked).toEqual([{ v: 1, ...YES }]);
});

test.each([
	JSON.stringify({ v: 1, ok: true, result: "other" }),
	JSON.stringify({ v: 2, ok: true, result: "sent" }),
	"not json",
	null,
])("words the launcher was told to send may have gone: %s", async (reply) => {
	const at = { ...(await launcher(reply)), timeoutMs: reply ? 1000 : 20 };
	expect(await askFleetLaunch(YES, at)).toEqual({
		op: "open-send",
		result: "unsure",
	});
});

test("a yes nobody read, or an old launcher refused, sent nothing", async () => {
	const socket = join(tmpdir(), "fleet-launch-missing.sock");
	expect(await askFleetLaunch(YES, { socket })).toBeNull();
	const old = await launcher(JSON.stringify({ v: 1, ok: false, error: "op" }));
	expect(await askFleetLaunch(YES, old)).toEqual({
		op: "open-send",
		result: "refused",
	});
});

test("a yes names its words by their hash alone", () => {
	for (const words of ["See you at six", "", `${HASH}\nhi`]) {
		expect(fleetLaunchRequest.safeParse({ ...YES, words }).success).toBe(false);
	}
	const words = "v2:Sample+hash/7=";
	expect(fleetLaunchRequest.parse({ ...YES, words })).toEqual({
		...YES,
		words,
	});
});

test("closing the words tells the launcher", async () => {
	const at = await launcher(JSON.stringify({ ok: true }));
	const hide = { op: "open-hide" as const, ...ITEM };
	expect(await askFleetLaunch(hide, at)).toEqual({ op: "open-hide" });
	expect(at.asked).toEqual([{ v: 1, ...hide }]);
});

test("a card asks for its words, and hears when there are none", async () => {
	const open = { op: "open-words" as const, ...ITEM };
	for (const words of [true, false]) {
		const at = await launcher(JSON.stringify({ ok: true, words }));
		expect(await askFleetLaunch(open, at)).toEqual({ op: "open-words", words });
		expect(at.asked).toEqual([{ v: 1, ...open }]);
	}
});

test("a launcher from before the cards has no words for them", async () => {
	const at = await launcher(JSON.stringify({ ok: false, error: "op" }));
	const asked = askFleetLaunch({ op: "open-words", ...ITEM }, at);
	expect(await asked.catch(() => null)).toBeNull();
});
