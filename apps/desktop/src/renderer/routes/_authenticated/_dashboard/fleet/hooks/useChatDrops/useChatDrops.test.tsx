import {
	afterAll,
	afterEach,
	beforeEach,
	expect,
	jest,
	mock,
	test,
} from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
const { act, cleanup, fireEvent, render } = await import(
	"@testing-library/react"
);
const { useChatDrops } = await import("./useChatDrops");

/** happy-dom's own leaves out what was dropped, and where a drag went. */
const DomDragEvent = window.DragEvent;
class CarryingDragEvent extends DomDragEvent {
	constructor(type: string, init?: DragEventInit) {
		super(type, init);
		for (const key of ["dataTransfer", "relatedTarget"] as const) {
			Object.defineProperty(this, key, {
				value: init?.[key] ?? null,
				configurable: true,
			});
		}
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
	const { isDropping, chatDrops } = useChatDrops();
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: what a window drops files on
		<div data-testid="outside" onDrop={inTerminal}>
			<div data-testid="edge" data-dropping={isDropping} {...chatDrops}>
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

test("a chat shows that it takes a file only while one is held over it", () => {
	const at = render(<Pane />);
	const { dataset } = at.getByTestId("edge");
	const draft = at.getByText("draft");
	fireEvent.dragOver(draft, { dataTransfer: { types: ["text/plain"] } });
	expect(dataset.dropping).toBe("false");
	fireEvent.dragOver(draft, dropped);
	expect(dataset.dropping).toBe("true");
	fireEvent.drop(draft, dropped);
	expect(dataset.dropping).toBe("false");
	fireEvent.dragOver(draft, dropped);
	fireEvent.dragLeave(draft, { relatedTarget: at.getByText("message") });
	expect(dataset.dropping).toBe("true");
	fireEvent.dragLeave(draft, { relatedTarget: at.getByTestId("outside") });
	expect(dataset.dropping).toBe("false");
});

test("a chat stops showing it when what the file was held over is gone", () => {
	jest.useFakeTimers();
	try {
		const at = render(<Pane />);
		const { dataset } = at.getByTestId("edge");
		const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));
		const draft = at.getByText("draft");
		fireEvent.dragOver(draft, dropped);
		wait(600);
		fireEvent.dragOver(draft, dropped);
		wait(600);
		expect(dataset.dropping).toBe("true");
		wait(600);
		expect(dataset.dropping).toBe("false");
	} finally {
		jest.useRealTimers();
	}
});
