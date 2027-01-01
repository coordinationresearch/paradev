import { afterEach, expect, test } from "bun:test";
import { act, renderHook } from "@testing-library/react";
import { type FleetSend, useFleetAsksStore } from "../../../../utils/fleetAsks";
import { useSentAnswer } from "./useSentAnswer";

const send = (text: string) =>
	({
		pick: { n: 0, set: null, text, edited: false },
		offered: [],
	}) as unknown as FleetSend;
const sendAt = (...sends: [string, FleetSend][]) =>
	act(() => useFleetAsksStore.setState({ sending: new Map(sends) }));
afterEach(() => sendAt());

function sentAt(first: string) {
	return renderHook(
		({ place, isInBox }) => {
			const sent = useSentAnswer(place);
			sent.drawn(sent.text !== null && isInBox);
			return sent;
		},
		{ initialProps: { place: first, isInBox: true } },
	);
}

test("another terminal never shows the answer sent from this one", () => {
	const at = sentAt("a");
	sendAt(["a", send("Yes")]);
	expect(at.result.current.text).toBe("Yes");
	at.rerender({ place: "b", isInBox: true });
	expect(at.result.current.text).toBeNull();
	sendAt();
	expect(at.result.current.text).toBeNull();
});

test("an answer that left the box is neither in it nor in the line again", () => {
	const at = sentAt("a");
	sendAt(["a", send("Yes")]);
	at.rerender({ place: "a", isInBox: false });
	at.rerender({ place: "a", isInBox: true });
	expect(at.result.current).toMatchObject({ text: null, isInLine: false });
	sendAt(["a", send("Yes")]);
	expect(at.result.current.text).toBe("Yes");
});

test("one that the box never had is in the line until it's in", () => {
	const at = sentAt("a");
	at.rerender({ place: "a", isInBox: false });
	sendAt(["a", send("Yes")]);
	expect(at.result.current).toMatchObject({ text: null, isInLine: true });
	sendAt();
	expect(at.result.current.isInLine).toBe(false);
});
