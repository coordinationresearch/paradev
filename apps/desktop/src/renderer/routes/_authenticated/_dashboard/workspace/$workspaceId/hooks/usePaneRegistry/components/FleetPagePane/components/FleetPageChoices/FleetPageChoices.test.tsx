import { afterEach, expect, mock, test } from "bun:test";
import type { FleetPageChange } from "shared/types/fleet-pages";
import { NO_CHOICES } from "../../utils/pageChoices";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { act, cleanup, fireEvent, render, waitFor } = await import(
	"@testing-library/react"
);
const { FleetPageChoices } = await import("./FleetPageChoices");

afterEach(cleanup);

const keep = [{ key: "plan", json: '"keep"' }];
const remove = [{ key: "plan", json: '"delete"' }];

function start(changes: FleetPageChange[], settleMs = 5) {
	const onSend = mock((_: FleetPageChange[]) => {});
	const bar = (shown: FleetPageChange[]) => (
		<FleetPageChoices
			{...NO_CHOICES}
			changes={shown}
			isWaiting
			onSend={onSend}
			settleMs={settleMs}
		/>
	);
	const view = render(bar(changes));
	const button = () =>
		view.getByRole("button", { name: "Send to session" }) as HTMLButtonElement;
	return {
		view,
		button,
		onSend,
		show: (next: FleetPageChange[]) => view.rerender(bar(next)),
	};
}

test("a value swapped at the press isn't sent, and turns the button off", async () => {
	const { view, button, onSend, show } = start(keep);
	await waitFor(() => expect(button().disabled).toBe(false));
	show(remove);
	expect(view.getByText('"delete"')).toBeTruthy();
	expect(button().disabled).toBe(true);
	fireEvent.click(button());
	expect(onSend).not.toHaveBeenCalled();
	await waitFor(() => expect(button().disabled).toBe(false));
	fireEvent.click(button());
	expect(onSend.mock.calls).toEqual([[remove]]);
});

test("the same list read again leaves the button on", async () => {
	const { button, show } = start(keep);
	await waitFor(() => expect(button().disabled).toBe(false));
	show(structuredClone(keep));
	expect(button().disabled).toBe(false);
});

test("a new list starts with the button off, and it never takes focus", async () => {
	const { button } = start(keep, 60_000);
	expect(button().disabled).toBe(true);
	cleanup();
	const next = start(keep);
	await waitFor(() => expect(next.button().disabled).toBe(false));
	expect(document.activeElement).toBe(document.body);
	expect(fireEvent.mouseDown(next.button())).toBe(false);
	act(() => next.button().focus());
	fireEvent.click(next.button());
	expect(document.activeElement).toBe(document.body);
});

test("the button shows its shortcut, which isn't part of its name", () => {
	const { button } = start(keep);
	expect(button().querySelector("kbd")?.textContent).toBeTruthy();
});

test("with nothing changed there's no bar", () => {
	expect(start([]).view.container.childElementCount).toBe(0);
});
