import { afterEach, beforeEach, expect, test } from "bun:test";
import { act, cleanup, render } from "@testing-library/react";
import { useRef } from "react";
import { FLEET_PAGE_CHANNEL as channel } from "shared/types/fleet-pages";
import { usePageGlass } from "./usePageGlass";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let glass: ReturnType<typeof usePageGlass>;

function Viewer() {
	const viewer = useRef<HTMLDivElement>(null);
	glass = usePageGlass(viewer);
	return (
		<div ref={viewer}>
			<iframe title="page" />
		</div>
	);
}

function open() {
	const asked: unknown[] = [];
	const { container } = render(<Viewer />);
	const frame = container.querySelector("iframe") as HTMLIFrameElement;
	const page = { postMessage: (message: unknown) => asked.push(message) };
	Object.defineProperty(frame, "contentWindow", { value: page });
	const say = (data: unknown, source: unknown = page) =>
		act(() => {
			const event = new Event("message");
			Object.assign(event, { data, source });
			window.dispatchEvent(event);
		});
	return { frame, asked, say };
}

const root = document.documentElement;
beforeEach(() => {
	root.dataset.fleetGlass = "max";
});
afterEach(() => {
	cleanup();
	delete root.dataset.fleetGlass;
});

test("a page is asked for a clear ground when it is ready and once it has loaded", () => {
	const { frame, asked, say } = open();
	say({ channel, type: "ready" });
	act(() => {
		frame.dispatchEvent(new Event("load"));
	});
	const request = { channel, type: "glass", theme: "dark" };
	expect(asked).toEqual([request, request]);
	expect(glass).toEqual({ theme: "dark", isClear: false });
	say({ channel, type: "glass", isClear: true });
	expect(glass.isClear).toBe(true);
	say({ channel, type: "ready" });
	expect(glass.isClear).toBe(false);
});

test("only the framed page can say that it is clear", () => {
	const { say } = open();
	say({ channel, type: "glass", isClear: true }, {});
	say({ channel: "other", type: "glass", isClear: true });
	say(null);
	expect(glass.isClear).toBe(false);
});
