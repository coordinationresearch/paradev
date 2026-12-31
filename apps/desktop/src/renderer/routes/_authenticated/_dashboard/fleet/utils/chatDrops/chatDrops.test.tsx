import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { chatDrops } = await import("./chatDrops");

/** happy-dom's own leaves out what was dropped. */
const DomDragEvent = window.DragEvent;
class CarryingDragEvent extends DomDragEvent {
	constructor(type: string, init?: DragEventInit) {
		super(type, init);
		Object.defineProperty(this, "dataTransfer", {
			value: init?.dataTransfer,
			configurable: true,
		});
	}
}

const inTerminal = mock();
const inBox = mock();

/** The message box listens on its form itself, as `PromptInput` does. */
function Box() {
	const ref = useRef<HTMLFormElement>(null);
	useEffect(() => {
		const form = ref.current;
		const onDrop = (event: DragEvent) => inBox(event.dataTransfer?.files);
		form?.addEventListener("drop", onDrop);
		return () => form?.removeEventListener("drop", onDrop);
	}, []);
	return <form ref={ref} />;
}

/** The pane draws its Drafts in the chat, from outside it. */
function Pane() {
	const [slot, setSlot] = useState<HTMLElement | null>(null);
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: what a window drops files on
		<div data-testid="outside" onDrop={inTerminal}>
			<div data-testid="edge" {...chatDrops}>
				<div data-theme-surface="chat">
					<p>message</p>
					<div ref={setSlot} />
					<Box />
				</div>
				{slot && createPortal(<button type="button">draft</button>, slot)}
			</div>
		</div>
	);
}

const files = [new File(["x"], "Screenshot.png", { type: "image/png" })];
const dropped = { dataTransfer: { files, types: ["Files"] } };

beforeEach(() => {
	window.DragEvent = CarryingDragEvent;
	inTerminal.mockReset();
	inBox.mockReset();
});
afterEach(cleanup);
afterAll(async () => {
	window.DragEvent = DomDragEvent;
	if (!alreadyRegistered) await GlobalRegistrator.unregister();
});

test("a file dropped anywhere on a chat goes in its message box once, and never in the terminal", () => {
	const at = render(<Pane />);
	const places = [
		at.getByText("draft"),
		at.getByText("message"),
		at.getByTestId("edge"),
	];
	for (const place of places) {
		inBox.mockReset();
		expect(fireEvent.dragOver(place, dropped)).toBe(false);
		expect(fireEvent.drop(place, dropped)).toBe(false);
		expect(inBox.mock.calls).toEqual([[files]]);
	}
	expect(inTerminal).not.toHaveBeenCalled();
});
