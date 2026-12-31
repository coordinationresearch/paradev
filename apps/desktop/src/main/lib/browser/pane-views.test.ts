import { describe, expect, mock, test } from "bun:test";
import { EventEmitter } from "node:events";
import { type BrowserWindow, WebContentsView } from "electron";
import { paneViews } from "./pane-views";

function createWindow(addChildView: (view: WebContentsView) => void) {
	return Object.assign(new EventEmitter(), {
		webContents: new EventEmitter(),
		contentView: { addChildView, removeChildView() {} },
	}) as unknown as BrowserWindow;
}

test("browser panes opt out of Electron's automatic focus on navigation", () => {
	const window = createWindow(() => {});

	try {
		paneViews.create("background", window, "about:blank");
		expect(WebContentsView).toHaveBeenLastCalledWith({
			webPreferences: expect.objectContaining({ focusOnNavigation: false }),
		});
	} finally {
		paneViews.destroy("background");
	}
});

test("a background browser has a viewport before it joins the window", () => {
	const attach = mock((view: WebContentsView) => {
		expect(view.setVisible).toHaveBeenLastCalledWith(false);
		expect(view.setBounds).toHaveBeenLastCalledWith(
			expect.objectContaining({ width: 1280, height: 720 }),
		);
	});

	try {
		paneViews.create("offscreen", createWindow(attach), "about:blank");
		expect(attach).toHaveBeenCalledTimes(1);
	} finally {
		paneViews.destroy("offscreen");
	}
});

describe("a page that held the keyboard gives it back to the window", () => {
	const rect = { x: 0, y: 0, width: 100, height: 100 };

	function mockPage() {
		const page = Object.assign(new EventEmitter(), {
			isDestroyed: () => false,
			setVisualZoomLevelLimits: () => Promise.resolve(),
			loadURL: () => Promise.resolve(),
			close() {},
			getZoomFactor: () => 1,
			navigationHistory: { canGoBack: () => false, canGoForward: () => false },
		});
		(
			WebContentsView as unknown as ReturnType<typeof mock>
		).mockImplementationOnce(() => ({
			setBounds() {},
			setVisible() {},
			webContents: page,
		}));
		return page;
	}

	function setup({ isWindowFocused = true } = {}) {
		const page = mockPage();
		const focusHost = mock();
		const window = createWindow(() => {});
		const state = { isWindowFocused };
		Object.assign(window, {
			isFocused: () => state.isWindowFocused,
			isDestroyed: () => false,
		});
		Object.assign(window.webContents, {
			focus: focusHost,
			isDestroyed: () => false,
			getZoomFactor: () => 1,
		});
		const paneId = crypto.randomUUID();
		paneViews.create(paneId, window, "about:blank");
		paneViews.place(paneId, rect, "shown");
		return { paneId, page, window, state, focusHost };
	}

	test.each(["hidden", "parked"] as const)("when it is %s", (placement) => {
		const { paneId, page, focusHost } = setup();
		page.emit("focus");
		paneViews.place(paneId, rect, "shown");
		expect(focusHost).not.toHaveBeenCalled();
		paneViews.place(paneId, rect, placement);
		paneViews.destroy(paneId);
		expect(focusHost).toHaveBeenCalledTimes(1);
	});

	test("when it is closed, by the app or by itself", () => {
		const closed = setup();
		closed.page.emit("focus");
		paneViews.destroy(closed.paneId);
		expect(closed.focusHost).toHaveBeenCalledTimes(1);

		const itself = setup();
		itself.page.emit("focus");
		itself.page.emit("destroyed");
		expect(itself.focusHost).toHaveBeenCalledTimes(1);
	});

	test("but not when the window took it first", () => {
		const { paneId, page, window, focusHost } = setup();
		page.emit("focus");
		window.webContents.emit("focus");
		paneViews.destroy(paneId);
		expect(focusHost).not.toHaveBeenCalled();
	});

	test("once the user is back, when another app is in front", () => {
		const { paneId, page, window, state, focusHost } = setup({
			isWindowFocused: false,
		});
		page.emit("focus");
		paneViews.destroy(paneId);
		expect(focusHost).not.toHaveBeenCalled();
		state.isWindowFocused = true;
		window.emit("focus");
		window.emit("focus");
		expect(focusHost).toHaveBeenCalledTimes(1);
	});

	test("but not from a page that is shown again before the user is back", () => {
		const { paneId, page, window, state, focusHost } = setup({
			isWindowFocused: false,
		});
		page.emit("focus");
		paneViews.place(paneId, rect, "hidden");
		paneViews.place(paneId, rect, "shown");
		state.isWindowFocused = true;
		window.emit("focus");
		expect(focusHost).not.toHaveBeenCalled();
		paneViews.destroy(paneId);
	});

	test("even when a new page is in its pane before the user is back", () => {
		const { paneId, page, window, state, focusHost } = setup({
			isWindowFocused: false,
		});
		page.emit("focus");
		paneViews.destroy(paneId);
		mockPage();
		paneViews.create(paneId, window, "about:blank");
		paneViews.place(paneId, rect, "shown");
		state.isWindowFocused = true;
		window.emit("focus");
		expect(focusHost).toHaveBeenCalledTimes(1);
		paneViews.destroy(paneId);
	});
});
