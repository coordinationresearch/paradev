import { expect, test } from "bun:test";
import { clearsCloudPages, isCloudPage } from "./cloud-page-glass";

const PAGE =
	"https://037f734e-acfa-4b8c-883a-bfb15eb73836.frame.supersetusercontent.com/versions/1/~ticket/";

test("a cloud page is known by its own origin", () => {
	expect(isCloudPage(PAGE)).toBe(true);
	for (const url of [
		"https://037f734e-acfa-4b8c-883a-bfb15eb73836.example.org/",
		PAGE.replace(".com/", ".com.example.org/"),
		PAGE.replace("https", "http"),
		"about:blank",
		"",
	]) {
		expect(isCloudPage(url)).toBe(false);
	}
});

test("only a page the app itself frames gets the glass script", () => {
	const mainFrame = {};
	const ran: string[] = [];
	const frames = [
		{ name: "page", parent: mainFrame },
		{ name: "in a page", parent: {} },
	].map(({ name, parent }) => ({
		parent,
		once: (_event: "dom-ready", listener: () => void) => listener(),
		executeJavaScript: async () => ran.push(name),
	}));
	let navigate = (
		..._args: [unknown, string, number, string, boolean, number, number]
	) => {};
	clearsCloudPages(
		{
			mainFrame,
			on: (_event, listener) => {
				navigate = listener;
			},
		},
		(_processId, routingId) => frames[routingId],
	);
	navigate(null, "https://example.com/", 200, "", false, 1, 0);
	navigate(null, PAGE, 200, "", true, 1, 0);
	navigate(null, PAGE, 200, "", false, 1, 1);
	navigate(null, PAGE, 200, "", false, 1, 9);
	expect(ran).toEqual([]);
	navigate(null, PAGE, 200, "", false, 1, 0);
	expect(ran).toEqual(["page"]);
});
