import { afterEach, expect, test } from "bun:test";
import type { WaitingMessage } from "shared/types/waiting-messages";
import { askPlace, shownAsk, useFleetAsksStore } from "../fleetAsks";
import { useWaitingMessagesStore } from "../waitingMessages";
import { followAnsweredByMessage } from "./answeredByMessage";

const ask = {
	hostId: "h",
	workspace: "w",
	terminal: "t",
	id: "q1",
	hash: "a1",
	ask: "Ship it?",
	recommendation: "Yes",
};
const tell = (status: WaitingMessage["status"] | null) =>
	useWaitingMessagesStore.setState({
		messages: status
			? {
					t: {
						terminalId: "t",
						workspaceId: "w",
						hostId: "h",
						sessionId: null,
						text: "No, the green one",
						status,
						read: "live",
						rev: 1,
						changedAt: 1,
					},
				}
			: {},
	});
const isOffered = () =>
	shownAsk(useFleetAsksStore.getState(), askPlace("h", "w", "t")) !== null;

let stop = () => {};
const start = () => {
	useFleetAsksStore.getState().setAsks([ask]);
	stop = followAnsweredByMessage();
};
afterEach(() => {
	stop();
	tell(null);
	useFleetAsksStore.setState(useFleetAsksStore.getInitialState(), true);
});

test("a message any window sent answers the question it went to", () => {
	start();
	tell("waiting");
	tell("sending");
	expect(isOffered()).toBe(true);
	tell(null);
	expect(isOffered()).toBe(false);
});

test("so does one already on its way, for a question listed since", () => {
	tell("sending");
	stop = followAnsweredByMessage();
	useFleetAsksStore.getState().setAsks([ask]);
	expect(isOffered()).toBe(true);
	tell(null);
	expect(isOffered()).toBe(false);
	useFleetAsksStore.getState().setAsks([{ ...ask, id: "q2", ask: "Logo?" }]);
	expect(isOffered()).toBe(true);
});

test.each([
	["held", ["sending", "held", null]],
	["that waits again", ["sending", "waiting", null]],
	["the user discarded", ["waiting", null]],
] as const)("one %s answers nothing", (_, statuses) => {
	start();
	for (const status of statuses) tell(status);
	expect(isOffered()).toBe(true);
});
