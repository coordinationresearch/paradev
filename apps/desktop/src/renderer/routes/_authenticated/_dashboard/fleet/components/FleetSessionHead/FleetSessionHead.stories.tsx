import type { Meta, StoryObj } from "@storybook/react-vite";
import { createWorkspaceStore } from "@superset/panes";
import { useState } from "react";
import type { TerminalAgentBinding } from "renderer/hooks/host-service/useTerminalAgentBindings";
import type { PaneViewerData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { terminalView } from "../../utils/terminalView";
import { FleetSessionNameField } from "../FleetSessionName/components/FleetSessionNameField";
import {
	FleetSessionHeadSlot,
	SessionHeadProvider,
	useIsNamePlaceUnsure,
	useSessionHeadSlot,
} from ".";

const agents = new Map([
	["terminal", { agentId: "claude" } as TerminalAgentBinding],
]);

function Name({ isKnown }: { isKnown: boolean }) {
	return (
		<FleetSessionNameField
			workspace={{ id: "story", hostId: "studio", name: "🧮 Tax rounding" }}
			project={null}
			headSlot={useSessionHeadSlot()}
			isPlaceUnsure={useIsNamePlaceUnsure(isKnown ? agents : undefined)}
			onRename={() => true}
		/>
	);
}

function Opening({
	width = 600,
	hasSetupTab = false,
}: {
	width?: number;
	hasSetupTab?: boolean;
}) {
	const [store] = useState(() => {
		const opened = createWorkspaceStore<PaneViewerData>({
			initialState: {
				version: 1,
				activeTabId: "tab",
				tabs: [
					{
						id: "tab",
						createdAt: 0,
						activePaneId: "pane",
						layout: { type: "pane", paneId: "pane" },
						panes: {
							pane: {
								id: "pane",
								kind: "terminal",
								data: { terminalId: "terminal" },
							},
						},
					},
				],
			},
		});
		if (hasSetupTab) {
			opened.getState().addTab({
				id: "setup",
				titleOverride: "Workspace Setup",
				focus: false,
				panes: [{ kind: "terminal", data: { terminalId: "setup" } }],
			});
			opened.getState().setActiveTab("tab");
		}
		return opened;
	});
	const [step, setStep] = useState(0);
	return (
		<SessionHeadProvider store={store}>
			<div className="relative h-32 bg-background" style={{ width }}>
				<Name isKnown={step > 0} />
				{step > 1 && <FleetSessionHeadSlot paneId="pane" />}
			</div>
			<button type="button" onClick={() => setStep(step + 1)}>
				Next step
			</button>
			<button
				type="button"
				onClick={() => store.getState().setActiveTab("setup")}
			>
				Show setup
			</button>
		</SessionHeadProvider>
	);
}

const meta = {
	component: Opening,
	beforeEach: () => {
		terminalView.choose(true);
		return () => terminalView.choose(false);
	},
} satisfies Meta<typeof Opening>;

export default meta;
type Story = StoryObj<typeof meta>;

const nameIn = (canvas: HTMLElement) =>
	canvas.querySelector("[data-fleet-session-name]");
const next = (canvas: HTMLElement) =>
	userEvent.click(within(canvas).getByRole("button", { name: "Next step" }));

export const WaitsForItsChat: Story = {
	play: async ({ canvasElement }) => {
		await expect(nameIn(canvasElement)).not.toBeVisible();
		await next(canvasElement);
		await expect(nameIn(canvasElement)).not.toBeVisible();
		await next(canvasElement);
		await expect(nameIn(canvasElement)).toBeVisible();
		await expect(nameIn(canvasElement)?.clientHeight).toBe(85);
	},
};

export const SetupTabBehind: Story = {
	args: { hasSetupTab: true },
	play: async ({ canvasElement }) => {
		await next(canvasElement);
		await next(canvasElement);
		await expect(nameIn(canvasElement)?.clientHeight).toBe(85);
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "Show setup" }),
		);
		await expect(nameIn(canvasElement)).toBeVisible();
		await expect(nameIn(canvasElement)?.clientHeight).toBeLessThan(30);
	},
};

export const NarrowChat: Story = {
	args: { width: 420 },
	play: async ({ canvasElement }) => {
		await next(canvasElement);
		await next(canvasElement);
		await expect(nameIn(canvasElement)).toBeVisible();
		await expect(nameIn(canvasElement)?.clientHeight).toBeLessThan(30);
	},
};

export const NoChatComes: Story = {
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(nameIn(canvasElement)).toBeVisible(), {
			timeout: 2500,
		});
	},
};
