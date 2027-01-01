import { afterAll, afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { TooltipProvider } from "@superset/ui/tooltip";
import { useArchiveWorkspaceIntent } from "renderer/stores/archive-workspace-intent";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { FleetArchiveButton } = await import("./FleetArchiveButton");

// The provider draws nothing without a language.
if (!i18n.locale) i18n.loadAndActivate({ locale: "en", messages: {} });

let now = 0;
const clock = spyOn(performance, "now").mockImplementation(() => now);
afterAll(async () => {
	clock.mockRestore();
	if (!alreadyRegistered) await GlobalRegistrator.unregister();
});
afterEach(cleanup);
beforeEach(() => {
	now += 10_000;
	useArchiveWorkspaceIntent.setState({ queue: [] });
});

const asked = () =>
	useArchiveWorkspaceIntent
		.getState()
		.queue.flatMap(({ workspaceIds }) => workspaceIds);

function sessions(shown: Record<string, boolean>) {
	const buttons = Object.entries(shown).map(([id, isShown]) => (
		<div key={id} data-testid={id}>
			<FleetArchiveButton workspaceId={id} isShown={isShown} />
		</div>
	));
	return (
		<I18nProvider i18n={i18n}>
			<TooltipProvider>{buttons}</TooltipProvider>
		</I18nProvider>
	);
}
const press = (container: HTMLElement, id: string) =>
	fireEvent.click(
		container.querySelector(`[data-testid="${id}"] button`) as Element,
	);

test("archives the session it is in", () => {
	const { container } = render(sessions({ one: true }));
	now += 1_000;
	press(container, "one");
	expect(asked()).toEqual(["one"]);
});

test("a double click archives one session, though the next is loaded already", () => {
	const { container } = render(sessions({ one: true, two: true }));
	now += 1_000;
	press(container, "one");
	now += 200;
	press(container, "two");
	expect(asked()).toEqual(["one"]);
	now += 1_000;
	press(container, "two");
	expect(asked()).toEqual(["one", "two"]);
});

test("a click meant for Send, whose place it takes, archives nothing", () => {
	const { container, rerender } = render(sessions({ one: false }));
	now += 5_000;
	rerender(sessions({ one: true }));
	now += 300;
	press(container, "one");
	expect(asked()).toEqual([]);
});
