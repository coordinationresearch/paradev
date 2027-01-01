import { beforeEach, describe, expect, test } from "bun:test";
import {
	mkdirSync,
	mkdtempSync,
	renameSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readRequests } from "../fleet-upkeep";
import {
	newestRequests,
	PRIVATE_REQUESTS,
	readPrivateRequests,
} from "./private-requests";

const NOW = 1_798_000_010;
const PAGE = "fp-0123456789abcdef0123456789abcdef";
const PUBLISH = `pub-${"b".repeat(32)}`;
/** The example in the request contract, byte for byte. */
const EXAMPLE = `{"contract":1,"kind":"private-page","workspace":"demo-workspace","page":"${PAGE}","revision":3,"at":1798000000.25}`;

let dir: string;
const write = (name: string, text: string) =>
	writeFileSync(join(dir, PRIVATE_REQUESTS, name), text);
const read = () => readPrivateRequests(dir, NOW);

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), "private-requests-"));
	mkdirSync(join(dir, PRIVATE_REQUESTS));
	mkdirSync(join(dir, "pages"));
});

describe("readPrivateRequests", () => {
	test("reads the contract's example, which no cloud reader sees", () => {
		write("demo-workspace.json", EXAMPLE);
		expect(read()).toEqual([
			{
				workspaceId: "demo-workspace",
				page: PAGE,
				revision: 3,
				at: 1798000000.25,
			},
		]);
		expect(readRequests(dir)).toEqual([]);
	});

	test("reads a publish in place of the revision, and says which it was", () => {
		const { revision: _, ...rest } = JSON.parse(EXAMPLE);
		write("demo-workspace.json", JSON.stringify({ ...rest, publish: PUBLISH }));
		expect(read()).toEqual([
			{
				workspaceId: "demo-workspace",
				page: PAGE,
				publish: PUBLISH,
				at: 1798000000.25,
			},
		]);
	});

	test("takes a title beside a publish, and never beside a revision", () => {
		const { revision, ...rest } = JSON.parse(EXAMPLE);
		const titled = (title: string, named: object) => {
			write(
				"demo-workspace.json",
				JSON.stringify({ ...rest, ...named, title }),
			);
			return read().map((request) => request.title);
		};
		const longest = "🎛️".repeat(60);
		expect(titled(longest, { publish: PUBLISH })).toEqual([longest]);
		expect(titled(`${longest}!`, { publish: PUBLISH })).toEqual([]);
		expect(titled("Invented plan", { revision })).toEqual([]);
	});

	test.each([
		["another contract", { contract: 2 }],
		["another kind", { kind: "page" }],
		["a cloud slug beside the page", { slug: "plan" }],
		["another workspace than its file", { workspace: "other" }],
		["a page id that isn't one", { page: "plan" }],
		["neither a revision nor a publish", { revision: undefined }],
		["both a revision and a publish", { publish: PUBLISH }],
		["a publish that isn't one", { revision: undefined, publish: "plan" }],
		["version zero", { revision: 0 }],
		["a time as text", { at: "1798000000" }],
		["a time far ahead", { at: NOW + 301 }],
		["more than 4096 bytes", { page: "a".repeat(5000) }],
	])("a file with %s is no request", (_, change) => {
		write(
			"demo-workspace.json",
			JSON.stringify({ ...JSON.parse(EXAMPLE), ...change }),
		);
		expect(read()).toEqual([]);
	});

	test("half a file, a dotfile, a link and no folder are no request", () => {
		write("demo-workspace.json", EXAMPLE.slice(0, 40));
		write(".demo-workspace.json", EXAMPLE);
		writeFileSync(join(dir, "elsewhere.json"), EXAMPLE);
		expect(read()).toEqual([]);
		const link = join(dir, PRIVATE_REQUESTS, "linked.json");
		symlinkSync(join(dir, "elsewhere.json"), link);
		renameSync(link, join(dir, PRIVATE_REQUESTS, "demo-workspace.json"));
		expect(read()).toEqual([]);
		expect(readPrivateRequests(join(dir, "nothing"), NOW)).toEqual([]);
	});
});

describe("newestRequests", () => {
	const cloud = (at: number) => ({ workspaceId: "a", slug: "plan", at });
	const own = (at: number) => ({
		workspaceId: "a",
		page: PAGE,
		revision: 1,
		at,
	});

	test("the newest of both kinds wins, and a tie stays private", () => {
		expect(newestRequests([cloud(2)], [own(1)])).toEqual([cloud(2)]);
		expect(newestRequests([cloud(1)], [own(2)])).toEqual([own(2)]);
		expect(newestRequests([cloud(2)], [own(2)])).toEqual([own(2)]);
	});
});
