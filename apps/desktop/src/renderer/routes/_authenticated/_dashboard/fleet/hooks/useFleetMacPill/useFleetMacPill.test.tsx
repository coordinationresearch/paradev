import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { macPill } from "./useFleetMacPill";

const HOST = { name: "Mini64", image: "data:image/png;base64,AA==" };
const load = (perCore: number, level: "ok" | "busy" | "overloaded") => ({
	hostId: "mini",
	perCore,
	level,
});
const moved = (why: string) => ({
	hostId: "mini",
	label: "Mini64",
	from: "max",
	fromLabel: "Mac64",
	why,
});
const words = (pill: ReturnType<typeof macPill>) =>
	renderToStaticMarkup(pill.load).replace(/<[^>]+>/g, "");

test("a moved session shows the Mac's load, and why it moved only in the tooltip", () => {
	const pill = macPill(HOST, load(0.4, "ok"), moved("sick"));
	expect(words(pill)).toBe("0.4/core");
	expect(pill.title).toBe(
		"Mini64, load 0.4 per core. Mac64 is failing its health check",
	);
});

test("a busy Mac's load takes the sidebar's color, a quiet one's none", () => {
	const drawn = (pill: ReturnType<typeof macPill>) =>
		renderToStaticMarkup(pill.load);
	expect(drawn(macPill(HOST, load(4.4, "overloaded"), null))).toContain(
		"text-red-500",
	);
	expect(drawn(macPill(HOST, load(0.4, "ok"), null))).not.toContain("text-");
});

test("what Fleet doesn't know leaves upstream's button", () => {
	expect(macPill(null, null, null)).toEqual({
		icon: undefined,
		load: null,
		title: undefined,
	});
	expect(macPill(HOST, null, moved("a newer reason")).title).toBeUndefined();
});

test("a narrow window has a dot in the load's color in place of the number", () => {
	const drawn = (level: "ok" | "busy" | "overloaded") =>
		renderToStaticMarkup(macPill(HOST, load(1, level), null).load);
	expect(drawn("ok")).toContain("sm:hidden bg-emerald-500");
	expect(drawn("overloaded")).toContain("sm:hidden bg-current");
	expect(drawn("overloaded")).toContain("text-red-500");
});
