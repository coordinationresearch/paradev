import { expect, test } from "bun:test";
import { connectionNotice } from "./connectionNotice";

const HOUR = 3_600_000;
const NOW = 100 * HOUR;
type Input = Parameters<typeof connectionNotice>[0];
const link: NonNullable<Input["link"]> = {
	phase: "waiting",
	since: NOW,
	savedAt: NOW - 18 * HOUR,
	wasLive: false,
	copies: 1,
};
const notice = (over: Partial<Input> = {}) =>
	connectionNotice({
		hostName: "Studio32",
		thisMacName: "Laptop",
		isInternetDown: false,
		isHostOffline: false,
		isMacAnswering: false,
		isHostDown: false,
		hostDownSince: null,
		hasConnected: true,
		link: null,
		...over,
	});

test("says nothing while both links are fine", () => {
	expect(notice({ isInternetDown: true })).toBeNull();
});

test("a terminal alone shows the pill, with the age of its old screen", () => {
	expect(notice({ link })).toMatchObject({
		label: "Connecting…",
		hostName: "Studio32",
		since: NOW,
		savedAt: link.savedAt,
	});
	expect(notice({ link: { ...link, wasLive: true } })?.label).toBe(
		"Reconnecting…",
	);
});

test("the host's link alone keeps ParaDev's own words", () => {
	expect(notice({ isHostDown: true, hostDownSince: NOW })).toBeNull();
});

test("counts from the first of the two to notice", () => {
	const input = { link, isHostDown: true, hostDownSince: NOW - 5_000 };
	expect(notice(input)?.since).toBe(NOW - 5_000);
});

test("a screen that was live when the link dropped has no age", () => {
	const fresh = { ...link, savedAt: NOW - 3_000 };
	expect(notice({ link: fresh })?.savedAt).toBeNull();
});

test("blames this Mac when nothing answers it, even if the host looks offline", () => {
	const down = { link, isInternetDown: true, isHostOffline: true };
	expect(notice(down)).toMatchObject({
		label: "Laptop's internet is down",
		hostName: null,
	});
	expect(notice({ ...down, thisMacName: null })?.label).toBe(
		"This Mac's internet is down",
	);
});

test("names an offline Mac, with a time only when it was seen online", () => {
	const off = { isHostOffline: true, isHostDown: true, hostDownSince: NOW };
	expect(notice(off)).toMatchObject({
		label: "Studio32 is offline",
		offlineSince: NOW,
	});
	expect(notice({ ...off, hasConnected: false })).toMatchObject({
		since: null,
		offlineSince: null,
	});
});

test("a Mac that Fleet still reads isn't called offline, only its Paradev", () => {
	const off = { isHostOffline: true, isHostDown: true, hostDownSince: NOW };
	const up = notice({ ...off, isMacAnswering: true });
	expect(up).toMatchObject({
		label: "Paradev is offline on Studio32",
		offlineSince: NOW,
		isMacOffline: true,
	});
	expect(up?.detail).toContain("Studio32 is up");
	expect(notice({ isMacAnswering: true })).toBeNull();
});

test("catching up has nothing to retry, and yields to a host that's down", () => {
	const catching = { ...link, phase: "catching-up" as const };
	expect(notice({ link: catching })).toMatchObject({
		label: "Catching up…",
		since: null,
		canRetry: false,
	});
	expect(
		notice({ link: catching, isHostDown: true, hostDownSince: NOW })?.label,
	).toBe("Connecting…");
});
