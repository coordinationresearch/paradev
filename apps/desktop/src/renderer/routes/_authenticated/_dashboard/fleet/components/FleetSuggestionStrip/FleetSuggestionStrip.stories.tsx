import type { Meta, StoryObj } from "@storybook/react-vite";
import type { FleetAsk } from "main/lib/fleet-asks";
import { useEffect, useRef, useState } from "react";
import { StoryElectronTrpcProvider } from "renderer/lib/storybook/StoryElectronTrpcProvider";
import { getDefaultTerminalAppearance } from "renderer/lib/terminal/appearance";
import { waitForFontReady } from "renderer/lib/terminal/font-settle";
import {
	attachToContainer,
	createRuntime,
	disposeRuntime,
	type TerminalRuntime,
} from "renderer/lib/terminal/terminal-runtime";
import { expect, fireEvent, spyOn, waitFor, within } from "storybook/test";
import { useFleetAsksStore } from "../../utils/fleetAsks";
import { FleetSuggestionStrip } from "./FleetSuggestionStrip";

const LONG =
	"Yes, ship the blue icon now, keep the red one for the beta, and tell the design channel once both builds are out";
const SCREEN = [
	...Array.from({ length: 60 }, (_, n) => `  checked icon ${n + 1} of 60`),
	"",
	"● Both icons are ready.",
	"  Quick: should I ship the blue one?",
	"",
	"❯ ",
].join("\r\n");
const ask = (terminal: string, recommendation: string): FleetAsk => ({
	hostId: "studio",
	workspace: "icons",
	terminal,
	id: `question-${terminal}`,
	hash: "a1",
	ask: "Should I ship the blue one?",
	recommendation,
});

/** Every size each terminal took, and every byte it would have sent. */
const seen = new Map<
	string,
	{ runtime: TerminalRuntime; sizes: string[]; sent: string[] }
>();

/** A real terminal over the strip, laid out as in a workspace. */
function Pane({ id }: { id: string }) {
	const surface = useRef<HTMLDivElement>(null);
	const [runtime, setRuntime] = useState<TerminalRuntime | null>(null);
	useEffect(() => {
		if (!surface.current) return;
		const created = createRuntime(id, getDefaultTerminalAppearance(), {
			initialBuffer: SCREEN,
		});
		const sizes: string[] = [];
		const sent: string[] = [];
		created.terminal.onResize(({ cols, rows }) =>
			sizes.push(`${cols}x${rows}`),
		);
		created.terminal.onData((data) => sent.push(data));
		seen.set(id, { runtime: created, sizes, sent });
		attachToContainer(created, surface.current, undefined, { focus: false });
		setRuntime(created);
		return () => {
			seen.delete(id);
			disposeRuntime(created);
		};
	}, [id]);
	return (
		<div
			className="flex h-full min-w-0 flex-1 flex-col border p-2"
			data-testid={id}
		>
			<div className="relative min-h-0 flex-1 overflow-hidden">
				<div ref={surface} className="h-full w-full" />
			</div>
			<FleetSuggestionStrip
				hostId="studio"
				workspaceId="icons"
				terminalId={id}
				terminal={runtime?.terminal ?? null}
				surfaceRef={surface}
			/>
		</div>
	);
}

const meta = {
	component: Pane,
	beforeEach: () => {
		useFleetAsksStore.setState(useFleetAsksStore.getInitialState(), true);
		// A screenshot can't read a WebGL terminal, so this one draws in the DOM.
		const { getContext } = HTMLCanvasElement.prototype;
		const spy = spyOn(HTMLCanvasElement.prototype, "getContext");
		spy.mockImplementation(function (
			this: HTMLCanvasElement,
			...[kind, options]: Parameters<typeof getContext>
		) {
			return kind === "webgl2" ? null : getContext.call(this, kind, options);
		} as typeof getContext);
		return () => spy.mockRestore();
	},
	render: ({ id }) => (
		<StoryElectronTrpcProvider
			answers={{
				"window.askFleetLaunch": () => ({
					op: "answer",
					sent: true,
					why: null,
					uncertain: false,
				}),
			}}
		>
			<div className="flex h-[340px] w-[720px] max-w-full">
				<Pane id={id} />
			</div>
		</StoryElectronTrpcProvider>
	),
} satisfies Meta<typeof Pane>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The terminal once it has taken its pane's size. */
async function settled(id: string) {
	await waitFor(() => expect(seen.get(id)?.sizes.length).toBeGreaterThan(0));
	const at = seen.get(id);
	if (!at) throw new Error(`No terminal ${id}`);
	// The terminal measures again once its font has loaded.
	const { fontFamily = "", fontSize = 14 } = at.runtime.terminal.options;
	await waitForFontReady({ fontFamily, fontSize });
	let last = "";
	await waitFor(() => {
		const before = last;
		last = JSON.stringify(sizeOf(at.runtime));
		expect(last).toBe(before);
	});
	await waitFor(() =>
		expect(at.runtime.terminal.buffer.active.baseY).toBeGreaterThan(0),
	);
	return at;
}
const sizeOf = ({ terminal }: TerminalRuntime) => ({
	cols: terminal.cols,
	rows: terminal.rows,
});
const list = (...asks: FleetAsk[]) =>
	useFleetAsksStore.getState().setAsks(asks);
const take = (id: string) => {
	const input = seen.get(id)?.runtime.terminal.textarea;
	if (!input) throw new Error(`No input in ${id}`);
	return fireEvent.keyDown(input, { key: "Enter", altKey: true, keyCode: 13 });
};

export const Recommended: Story = {
	args: { id: "main" },
	play: async ({ canvasElement }) => {
		const { runtime, sizes, sent } = await settled("main");
		const { terminal } = runtime;
		terminal.focus();
		terminal.scrollToLine(5);
		const before = sizeOf(runtime);
		sizes.length = 0;

		list(ask("main", "Yes"));
		await within(canvasElement).findByRole("button");
		await waitFor(() => expect(sizes).toHaveLength(1));
		await expect(terminal.cols).toBe(before.cols);
		await expect(terminal.rows).toBeLessThan(before.rows);
		await expect(terminal.buffer.active.viewportY).toBe(5);
		await expect(terminal.textarea).toHaveFocus();

		await take("main");
		await waitFor(() => expect(sizeOf(runtime)).toEqual(before));
		await expect(sizes).toHaveLength(2);
		await expect(terminal.buffer.active.viewportY).toBe(5);
		await expect(terminal.textarea).toHaveFocus();
		await expect(sent).toEqual([]);

		// With no strip, the terminal gets the key.
		await take("main");
		await expect(sent).toEqual(["\x1b\r"]);

		terminal.scrollToBottom();
		sizes.length = 0;
		useFleetAsksStore.setState(useFleetAsksStore.getInitialState(), true);
		list({ ...ask("main", "Yes"), id: "next" });
		await waitFor(() => expect(sizes).toHaveLength(1));
		const { viewportY, baseY } = terminal.buffer.active;
		await expect(viewportY).toBe(baseY);
	},
};

export const NarrowSplit: Story = {
	args: { id: "left" },
	render: () => (
		<StoryElectronTrpcProvider answers={{}}>
			<div className="flex h-[340px] w-[520px]">
				<Pane id="left" />
				<Pane id="right" />
			</div>
		</StoryElectronTrpcProvider>
	),
	play: async ({ canvasElement }) => {
		const left = await settled("left");
		const right = await settled("right");
		const before = sizeOf(right.runtime);
		left.sizes.length = 0;
		list(ask("left", LONG));
		const pane = within(within(canvasElement).getByTestId("left"));
		const row = await pane.findByRole("button");
		await waitFor(() => expect(left.sizes).toHaveLength(1));
		await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
		await expect(
			within(within(canvasElement).getByTestId("right")).queryByRole("button"),
		).toBeNull();
		await expect(sizeOf(right.runtime)).toEqual(before);
	},
};
