import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useState } from "react";
import { env } from "renderer/env.renderer";
import {
	HostProjectsContext,
	type UseHostProjectsResult,
} from "renderer/hooks/host-projects/useHostProjects";
import type { UseHostWorkspacesResult } from "renderer/hooks/host-workspaces/useHostWorkspaces";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { SidebarStoryFrame } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarStoryFrame";
import { MarkdownView } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/MarkdownView";
import { HostWorkspacesContext } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import type { FleetSaid } from "shared/types/fleet-said";
import { expect, userEvent, waitFor, within } from "storybook/test";

const HOST = "studio";
const AT = new Date("2026-12-24T09:00:00Z").getTime();

const PROJECTS = {
	projects: [
		{
			projectKey: "books",
			name: "Books",
			icon: null,
			color: "#d9822b",
			repoOwner: null,
		},
	],
	hostResults: [],
	isReady: true,
} as unknown as UseHostProjectsResult;

const session = (
	id: string,
	name: string,
	tag?: string,
	projectId: string | null = null,
) => ({
	id,
	name,
	hostId: HOST,
	projectId,
	hostReachable: true,
	tags: tag ? [tag] : [],
});
const SESSIONS = [
	session("invoices", "🧾 Invoice totals ⏳ 3h", "🔥 grill"),
	session("refunds", "🚨 🧮 Refund rounding ⏳ 40m", "✋ quick", "books"),
	session("webhooks", "🔁 Webhook retries 🟢 25m · done ~7:00", "🏃 running"),
	session("image", "📦 Build image"),
	{ ...session("exports", "🗃️ Exports ⏳ 5h", "✋ quick"), archivedAt: AT },
];
const HOST_WORKSPACES = {
	workspaces: SESSIONS,
	archivedWorkspaces: [],
	findWorkspace: (id: string) => SESSIONS.find((row) => row.id === id),
	isReady: true,
	hostsSettled: true,
	cache: { resolveHostUrl: () => null, isSandboxHost: () => false },
} as unknown as UseHostWorkspacesResult;

const INVOICES: FleetSaid = {
	kind: "stop",
	at: AT,
	line: "Grill: answer Q1 and Q2, or say yes to both.",
	asked: "",
	asks: [
		{
			n: 1,
			title: "Where to round",
			body: "Round each line, or only the total?",
			rec: "Only the total. The lines still show two decimals.",
		},
		{
			n: 2,
			title: "Old invoices",
			body: "Should invoices already sent change too?",
			rec: "No. They stay as the customer has them.",
		},
	],
};

function WithSaid({ children }: { children: ReactNode }) {
	const utils = electronTrpc.useUtils();
	useState(() => {
		utils.window.getFleetHosts.setData(undefined, {
			[HOST]: {
				name: "Studio",
				symbol: null,
				ssh: null,
				key: "Studio",
				takes: "worker",
				image: null,
			},
		});
		utils.window.getFleetSaid.setData({ hostId: HOST }, { invoices: INVOICES });
	});
	return children;
}

const link = (id: string) =>
	`${env.NEXT_PUBLIC_WEB_URL.replace(/\/$/, "")}/workspaces/${id}`;

function Reply({ text, width = 560 }: { text: string; width?: number }) {
	return (
		<SidebarStoryFrame>
			<HostWorkspacesContext.Provider value={HOST_WORKSPACES}>
				<HostProjectsContext.Provider value={PROJECTS}>
					<WithSaid>
						<div className="p-6 font-sans text-sm" style={{ width }}>
							<MarkdownView text={text} final />
						</div>
					</WithSaid>
				</HostProjectsContext.Provider>
			</HostWorkspacesContext.Provider>
		</SidebarStoryFrame>
	);
}

const meta = {
	component: Reply,
	beforeEach: () => prepareSidebarStory(),
	args: {
		text: [
			"**Needs you**, answered in each session.",
			"",
			`- **[Invoice totals](${link("invoices")}):** take both picks? I'd say yes.`,
			`- **[✋ Refund rounding ⏳ 2h](${link("refunds")}):** round only the total? Yes.`,
			`- **[the webhook work](${link("webhooks")}):** nothing yet, it is still running.`,
			`- ${link("image")} has no question.`,
			`- **[✋ Exports ⏳ 5h](${link("exports")}):** put away, so it waits on nobody.`,
			`- **[Old invoices](${link("gone")}):** closed last week.`,
		].join("\n"),
	},
} satisfies Meta<typeof Reply>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Each link has its session's stage and time now, over whatever the message says. */
export const InAReply: Story = {
	play: async ({ canvasElement }) => {
		const links = await within(canvasElement).findAllByRole("link");
		await expect(links.map((row) => row.textContent)).toEqual([
			"Invoice totals3h🔥",
			"BRefund rounding40m✋",
			"the webhook work25m🏃",
			"📦 Build image",
			"Exports",
			"Old invoices",
		]);
		const icon = links[1]?.querySelector("[data-session-project]");
		const mark = links[0]?.querySelector("img");
		const drop = (of: Element | null | undefined, row: HTMLElement) =>
			(of?.getBoundingClientRect().top ?? 0) - row.getBoundingClientRect().top;
		await expect(
			Math.abs(drop(icon, links[1]) - drop(mark, links[0])),
		).toBeLessThan(1);
	},
};

export const InANarrowChat: Story = { args: { width: 300 } };

/** A name that meets the end of a line takes its last word along with the status. */
export const InAtALinesEnd: Story = {
	args: {
		text: `Also link with [Refund rounding](${link("refunds")})`,
		width: 268,
	},
	play: async ({ canvasElement }) => {
		const row = await within(canvasElement).findByRole("link");
		const box = row.closest<HTMLElement>(".p-6");
		if (!box) throw new Error("The reply has no box");
		for (let width = 240; width <= 380; width += 10) {
			box.style.width = `${width}px`;
			const end = [...row.getClientRects()].at(-1)?.width ?? 0;
			expect(end, `${width} px wide`).toBeGreaterThan(80);
		}
		box.style.width = "268px";
	},
};

export const WithItsCardOpen: Story = {
	decorators: [
		(Story) => (
			<div className="pt-64">
				<Story />
			</div>
		),
	],
	play: async ({ canvasElement }) => {
		const [first] = await within(canvasElement).findAllByRole("link");
		await userEvent.hover(first);
		const card = await within(document.body).findByText("Old invoices");
		await waitFor(() => expect(card).toBeVisible());
		await expect(within(document.body).getByText("waiting 3h")).toBeVisible();
		await expect(within(document.body).getByText("Studio")).toBeVisible();
	},
};
