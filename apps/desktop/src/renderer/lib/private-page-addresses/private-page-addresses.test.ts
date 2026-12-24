import { expect, test } from "bun:test";
import {
	dropPrivateAddresses,
	expectPrivateAddresses,
} from "./private-page-addresses";

test("no event carries a private page's address, wherever it sits", () => {
	expectPrivateAddresses();
	const secret = "http://127.0.0.1:49152/versions/2/~invented-token/";
	const event = {
		event: "$snapshot",
		properties: {
			$snapshot_data: [
				{
					type: 6,
					data: {
						plugin: "rrweb/network@1",
						payload: { requests: [{ name: `${secret}move.mp4` }] },
					},
				},
			],
			note: `failed at ${secret} twice`,
			other: "http://127.0.0.1:4000/trpc/versions",
		},
	};
	const sent = JSON.stringify(dropPrivateAddresses(event));
	expect(sent).not.toContain("invented-token");
	expect(sent).toContain("private-page: twice");
	expect(sent).toContain("http://127.0.0.1:4000/trpc/versions");
	expect(dropPrivateAddresses(null)).toBeNull();
});
