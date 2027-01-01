import fs from "node:fs/promises";
import { homedir } from "node:os";
import { msg } from "@lingui/core/macro";
import { i18n } from "@superset/i18n";
import { observable } from "@trpc/server/observable";
import { dialog, Menu } from "electron";
import log from "electron-log/main";
import { directMacs, startDirectMacs } from "main/lib/direct-macs";
import {
	type FleetAction,
	type FleetWords,
	fleetActionBoard,
} from "main/lib/fleet-actions";
import { type FleetAsk, fleetAskBoard } from "main/lib/fleet-asks";
import {
	drawFleetHosts,
	fleetRecovery,
	mergeFleetSession,
	moveFleetSession,
	readFleetLinks,
	readFleetSaid,
	setFleetPriority,
} from "main/lib/fleet-hosts";
import { askFleetLaunch, fleetLaunchRequest } from "main/lib/fleet-launch";
import { fleetLights } from "main/lib/fleet-lights";
import { type FleetLoad, fleetLoadBoard } from "main/lib/fleet-loads";
import { fleetMessages } from "main/lib/fleet-messages";
import {
	pageId,
	publishId,
	revisionNumber,
} from "main/lib/fleet-pages/contract";
import { readFleetPeople } from "main/lib/fleet-people";
import {
	type FleetRelaunch,
	fleetRelaunchBoard,
} from "main/lib/fleet-relaunch";
import {
	fleetUpkeepFiles,
	type OfferedPageRequest,
	type WorkspaceRank,
	type WorkspaceType,
	type WorkspaceWrote,
} from "main/lib/fleet-upkeep";
import { menuEmitter } from "main/lib/menu-events";
import { getOrg, setOrg } from "main/lib/window-registry/window-registry";
import { getImageMimeType } from "shared/file-types";
import type { DirectTable } from "shared/types/direct-macs";
import { z } from "zod";
import { publicProcedure, router } from "..";

// Chromium renders zoom factors 0.25–5 (level = log1.2(factor)); stepping
// past that would only bank presses that do nothing until the level walks back.
const MIN_ZOOM_LEVEL = Math.log(0.25) / Math.log(1.2);
const MAX_ZOOM_LEVEL = Math.log(5) / Math.log(1.2);

/** Fleet: the only words from an error that go in the log. */
const UNSENT_CODES = new Set([
	"BAD_GATEWAY",
	"BAD_REQUEST",
	"CONFLICT",
	"FORBIDDEN",
	"GATEWAY_TIMEOUT",
	"INTERNAL_SERVER_ERROR",
	"NOT_FOUND",
	"NO_ANSWER",
	"PAYLOAD_TOO_LARGE",
	"PRECONDITION_FAILED",
	"SERVICE_UNAVAILABLE",
	"TIMEOUT",
	"TOO_MANY_REQUESTS",
	"UNAUTHORIZED",
]);

export const createWindowRouter = () => {
	return router({
		// Windows and Linux hide the menu bar with the title bar, so the app
		// menu opens from a button in the top strip instead.
		popupApplicationMenu: publicProcedure.mutation(({ ctx }) => {
			const window = ctx.senderWindow;
			const menu = Menu.getApplicationMenu();
			if (!window || !menu) return { success: false };
			menu.popup({ window });
			return { success: true };
		}),

		// Windows and Linux draw the window-controls overlay; its colours follow
		// the app theme rather than the OS.
		setTitleBarOverlay: publicProcedure
			.input(
				z.object({
					color: z.string(),
					symbolColor: z.string(),
					height: z.number().int().positive().optional(),
				}),
			)
			.mutation(({ ctx, input }) => {
				const window = ctx.senderWindow;
				if (!window || process.platform === "darwin") return { success: false };
				window.setTitleBarOverlay(input);
				return { success: true };
			}),

		isMaximized: publicProcedure.query(({ ctx }) => {
			const window = ctx.senderWindow;
			if (!window) return false;
			return window.isMaximized();
		}),

		/** Open a new platform window on the same org as the calling window. */
		openNew: publicProcedure.mutation(({ ctx }) => {
			// Resolve the caller's org here (deterministic) rather than letting the
			// menu handler infer it from focus, which can shift before the handler runs.
			const orgId = ctx.senderWindow ? getOrg(ctx.senderWindow.id) : null;
			menuEmitter.emit("new-window", { orgId });
			return { success: true };
		}),

		/** The organization this window currently shows (per-window). */
		getActiveOrg: publicProcedure.query(({ ctx }) => {
			return ctx.senderWindow ? getOrg(ctx.senderWindow.id) : null;
		}),

		/** Set the organization for the calling window (window-local switch). */
		setActiveOrg: publicProcedure
			.input(z.object({ organizationId: z.string() }))
			.mutation(({ ctx, input }) => {
				if (!ctx.senderWindow) {
					return { success: false };
				}
				setOrg({
					windowId: ctx.senderWindow.id,
					orgId: input.organizationId,
				});
				return { success: true };
			}),

		getPlatform: publicProcedure.query(() => {
			return process.platform;
		}),

		// Authoritative page-zoom factor (1 = 100%); see useZoomFactor.
		getZoomFactor: publicProcedure.query(({ ctx }) => {
			const window = ctx.senderWindow;
			if (!window) return 1;
			return window.webContents.getZoomFactor();
		}),

		// Page zoom for the calling window, stepping like Electron's
		// zoomIn/zoomOut/resetZoom menu roles (0.5 zoom levels, 0 = 100%).
		zoom: publicProcedure
			.input(z.object({ direction: z.enum(["in", "out", "reset"]) }))
			.mutation(({ ctx, input }) => {
				const window = ctx.senderWindow;
				if (!window) return { success: false };
				const { webContents } = window;
				const next =
					input.direction === "reset"
						? 0
						: webContents.getZoomLevel() +
							(input.direction === "in" ? 0.5 : -0.5);
				webContents.setZoomLevel(
					Math.max(MIN_ZOOM_LEVEL, Math.min(MAX_ZOOM_LEVEL, next)),
				);
				return { success: true };
			}),

		getHomeDir: publicProcedure.query(() => {
			return homedir();
		}),

		/** Fleet: each Mac's name, symbol and color, by host id. */
		getFleetHosts: publicProcedure.query(() => drawFleetHosts()),

		/** Fleet: the people the app knows, the closest first. */
		getFleetPeople: publicProcedure.query(() => readFleetPeople()),

		/** Fleet: what each agent on a Mac said last, by workspace id. */
		getFleetSaid: publicProcedure
			.input(z.object({ hostId: z.string() }))
			.query(({ input }) => readFleetSaid(input.hostId)),

		/** Fleet: how the sessions on a Mac referred to others lately. */
		getFleetLinks: publicProcedure
			.input(z.object({ hostId: z.string() }))
			.query(({ input }) => readFleetLinks(input.hostId)),

		/** Fleet: which of the window's own workspaces have these words in their messages. */
		searchFleetMessages: publicProcedure
			.input(
				z.object({
					query: z.string().max(1000),
					workspaces: z.array(z.object({ id: z.string(), hostId: z.string() })),
				}),
			)
			.query(({ input }) =>
				fleetMessages.search(input.query, input.workspaces),
			),

		/** Fleet: `rules.json` as read now and on each change; null when missing. */
		onFleetRules: publicProcedure.subscription(() =>
			observable<unknown>((emit) => {
				const send = (rules: unknown) => emit.next(rules);
				send(fleetUpkeepFiles.currentRules());
				fleetUpkeepFiles.on("rules", send);
				return () => fleetUpkeepFiles.off("rules", send);
			}),
		),

		/** Fleet: each workspace's type as read now and on each change. */
		onFleetTypes: publicProcedure.subscription(() =>
			observable<WorkspaceType[]>((emit) => {
				const send = (types: WorkspaceType[]) => emit.next(types);
				send(fleetUpkeepFiles.currentTypes());
				fleetUpkeepFiles.on("types", send);
				return () => fleetUpkeepFiles.off("types", send);
			}),
		),

		/** Fleet: how the launcher orders each open question, as read now and on each change. */
		onFleetRanks: publicProcedure.subscription(() =>
			observable<WorkspaceRank[]>((emit) => {
				const send = (ranks: WorkspaceRank[]) => emit.next(ranks);
				send(fleetUpkeepFiles.currentRanks());
				fleetUpkeepFiles.on("ranks", send);
				return () => fleetUpkeepFiles.off("ranks", send);
			}),
		),

		/** Fleet: when the user last wrote to each session, as read now and on each change. */
		onFleetWrote: publicProcedure.subscription(() =>
			observable<WorkspaceWrote[]>((emit) => {
				const send = (wrote: WorkspaceWrote[]) => emit.next(wrote);
				send(fleetUpkeepFiles.currentWrote());
				fleetUpkeepFiles.on("wrote", send);
				return () => fleetUpkeepFiles.off("wrote", send);
			}),
		),

		/** Fleet: whether this window is in front, now and on each change. */
		onFleetFront: publicProcedure.subscription(({ ctx }) =>
			observable<boolean>((emit) => {
				const window = ctx.senderWindow;
				if (!window) return () => {};
				const front = () => emit.next(true);
				const behind = () => emit.next(false);
				emit.next(window.isFocused());
				window.on("focus", front);
				window.on("blur", behind);
				return () => {
					window.off("focus", front);
					window.off("blur", behind);
				};
			}),
		),

		/** Fleet: whether this window's stoplights show, now and on each change. */
		onFleetLights: publicProcedure.subscription(({ ctx }) =>
			observable<boolean>((emit) => {
				const id = ctx.senderWindow?.id;
				if (id === undefined) return () => {};
				const send = (change: { windowId: number; isShown: boolean }) => {
					if (change.windowId === id) emit.next(change.isShown);
				};
				emit.next(fleetLights.isShown(id));
				fleetLights.on("change", send);
				return () => fleetLights.off("change", send);
			}),
		),

		/** Fleet: the page requests main offers this window. */
		onFleetPages: publicProcedure.subscription(({ ctx }) =>
			observable<OfferedPageRequest>((emit) => {
				const id = ctx.senderWindow?.webContents.id;
				if (id === undefined) return () => {};
				const send = (request: OfferedPageRequest) => {
					if (request.targetWebContentsId === id) emit.next(request);
				};
				fleetUpkeepFiles.on("page", send);
				fleetUpkeepFiles.addSubscriber(id);
				return () => {
					fleetUpkeepFiles.off("page", send);
					fleetUpkeepFiles.removeSubscriber(id);
				};
			}),
		),

		/** Fleet: claim an offered page request just before applying it. */
		claimFleetPage: publicProcedure
			.input(
				z.object({
					workspaceId: z.string(),
					at: z.number(),
					page: pageId.optional(),
					revision: revisionNumber.optional(),
					publish: publishId.optional(),
				}),
			)
			.mutation(({ input }) => fleetUpkeepFiles.claim(input)),

		/** Fleet: a claimed request that couldn't be applied. */
		releaseFleetPage: publicProcedure
			.input(z.object({ workspaceId: z.string(), at: z.number() }))
			.mutation(({ input }) => {
				fleetUpkeepFiles.release(input);
				return { success: true };
			}),

		/** Fleet: which of this window's workspaces show a page, for `shown.json`. */
		reportFleetShown: publicProcedure
			.input(z.record(z.string(), z.boolean()))
			.mutation(({ ctx, input }) => {
				const id = ctx.senderWindow?.webContents.id;
				if (id !== undefined) fleetUpkeepFiles.report(id, input);
				return { success: true };
			}),

		/** Fleet: why a message from the chat view wasn't sent. It never holds the user's words. */
		noteFleetUnsent: publicProcedure
			.input(
				z.object({
					why: z.enum([
						"asking",
						"away",
						"behind",
						"closed",
						"draft",
						"failed",
						"files",
						"in-doubt",
						"menu",
						"queued",
						"starting",
					]),
					ms: z.number().nonnegative(),
					code: z
						.string()
						.transform((code) => (UNSENT_CODES.has(code) ? code : "OTHER"))
						.optional(),
				}),
			)
			.mutation(({ input: { why, ms, code } }) => {
				log.warn(
					`[fleet-chat] not sent after ${Math.round(ms)} ms: ${why}${code ? ` (${code})` : ""}`,
				);
			}),

		/** Fleet: marks a workspace urgent, high or neither on its own Mac. */
		setFleetPriority: publicProcedure
			.input(
				z.object({
					workspaceId: z.string(),
					hostId: z.string(),
					level: z.enum(["urgent", "high", "normal"]),
				}),
			)
			.mutation(({ input }) => setFleetPriority(input)),

		/** Fleet: moves a session to another Mac or agent, and answers once it has. */
		moveFleetSession: publicProcedure
			.input(
				z.object({
					workspaceId: z.string(),
					hostId: z.string(),
					to: z.string(),
					isProject: z.boolean().optional(),
				}),
			)
			.mutation(({ input }) => moveFleetSession(input)),

		/** Fleet: merges a session into another, and answers once it has. */
		mergeFleetSession: publicProcedure
			.input(
				z.object({
					workspaceId: z.string(),
					hostId: z.string(),
					into: z.string(),
				}),
			)
			.mutation(({ input }) => mergeFleetSession(input)),

		/** Fleet: what of a gone Mac's sessions can continue on another Mac; null while that's off. */
		getFleetRecovery: publicProcedure
			.input(z.object({ hostId: z.string() }))
			.query(({ input }) => fleetRecovery.read(input.hostId)),

		/** Fleet: continues a gone Mac's session on another Mac, and answers once that began. */
		startFleetRecovery: publicProcedure
			.input(z.object({ workspaceId: z.string(), isPartly: z.boolean() }))
			.mutation(({ input }) =>
				fleetRecovery.start(input.workspaceId, input.isPartly),
			),

		/** Fleet: what each session prepared for a person to open, now and on each change. */
		onFleetActions: publicProcedure.subscription(() =>
			observable<FleetAction[]>((emit) => {
				const send = (actions: FleetAction[]) => emit.next(actions);
				send(fleetActionBoard.current());
				fleetActionBoard.on("actions", send);
				return () => fleetActionBoard.off("actions", send);
			}),
		),

		/** Fleet: the words a session wants to send, while the user is asked about them. */
		onFleetWords: publicProcedure.subscription(() =>
			observable<FleetWords | null>((emit) => {
				const send = (words: FleetWords | null) => emit.next(words);
				send(fleetActionBoard.currentWords());
				fleetActionBoard.on("words", send);
				return () => fleetActionBoard.off("words", send);
			}),
		),

		/** Fleet: the open questions Take can answer, now and on each change. */
		onFleetAsks: publicProcedure.subscription(() =>
			observable<FleetAsk[]>((emit) => {
				const send = (asks: FleetAsk[]) => emit.next(asks);
				send(fleetAskBoard.current());
				fleetAskBoard.on("asks", send);
				return () => fleetAskBoard.off("asks", send);
			}),
		),

		/** Fleet: each Mac's load as read now and on each change. */
		onFleetLoads: publicProcedure.subscription(() =>
			observable<FleetLoad[]>((emit) => {
				const send = (loads: FleetLoad[]) => emit.next(loads);
				send(fleetLoadBoard.current());
				fleetLoadBoard.on("loads", send);
				return () => fleetLoadBoard.off("loads", send);
			}),
		),

		/** Fleet: the build that waits for a relaunch, now and on each change. */
		onFleetRelaunch: publicProcedure.subscription(() =>
			observable<FleetRelaunch | null>((emit) => {
				const send = (relaunch: FleetRelaunch | null) => emit.next(relaunch);
				send(fleetRelaunchBoard.current());
				fleetRelaunchBoard.on("relaunch", send);
				return () => fleetRelaunchBoard.off("relaunch", send);
			}),
		),

		askFleetRelaunch: publicProcedure.mutation(() => fleetRelaunchBoard.ask()),

		/** Fleet: asks the launcher where a session goes, for new screenshots, to open an action, or to send Take. */
		askFleetLaunch: publicProcedure
			.input(fleetLaunchRequest)
			.mutation(({ input }) => askFleetLaunch(input)),

		/** Fleet: which Macs this window may reach directly, now and on each change. */
		onDirectMacs: publicProcedure.subscription(() =>
			observable<DirectTable>((emit) => {
				startDirectMacs();
				const send = (table: DirectTable) => emit.next(table);
				send(directMacs.table());
				directMacs.on("table", send);
				return () => directMacs.off("table", send);
			}),
		),

		/** Fleet: a window is using this Mac, and the relay lets this user in. */
		wantDirectMac: publicProcedure
			.input(z.object({ routingKey: z.string(), userId: z.string() }))
			.mutation(({ input }) => {
				directMacs.want(input.routingKey, input.userId);
			}),

		/** Fleet: a direct request failed, or the relay refused this user. */
		reportDirectMac: publicProcedure
			.input(
				z.object({
					routingKey: z.string(),
					problem: z.enum(["failed", "refused"]),
				}),
			)
			.mutation(({ input }) => {
				if (input.problem === "refused") directMacs.refuse(input.routingKey);
				else directMacs.suspect(input.routingKey);
			}),

		/** Fleet: this Mac is back online, so test the links again. */
		nudgeDirectMacs: publicProcedure.mutation(() => {
			directMacs.nudge();
		}),

		getDirectoryStatus: publicProcedure
			.input(
				z.object({
					path: z.string(),
				}),
			)
			.query(async ({ input }) => {
				try {
					const stats = await fs.stat(input.path);
					return {
						exists: true,
						isDirectory: stats.isDirectory(),
					};
				} catch {
					return {
						exists: false,
						isDirectory: false,
					};
				}
			}),

		selectDirectory: publicProcedure
			.input(
				z
					.object({
						title: z.string().optional(),
						defaultPath: z.string().optional(),
					})
					.optional(),
			)
			.mutation(async ({ ctx, input }) => {
				const window = ctx.senderWindow;
				if (!window) {
					return { canceled: true, path: null };
				}

				const result = await dialog.showOpenDialog(window, {
					properties: ["openDirectory", "createDirectory"],
					title:
						input?.title ??
						i18n._(
							msg({
								message: "Select Directory",
							}),
						),
					defaultPath: input?.defaultPath ?? undefined,
				});

				if (result.canceled || result.filePaths.length === 0) {
					return { canceled: true, path: null };
				}

				return { canceled: false, path: result.filePaths[0] };
			}),

		selectImageFile: publicProcedure.mutation(async ({ ctx }) => {
			const window = ctx.senderWindow;
			if (!window) {
				return { canceled: true, dataUrl: null };
			}

			const result = await dialog.showOpenDialog(window, {
				properties: ["openFile"],
				title: i18n._(
					msg({
						message: "Select Organization Logo",
					}),
				),
				filters: [
					{
						name: i18n._(
							msg({
								message: "Images",
							}),
						),
						extensions: ["png", "jpg", "jpeg", "webp"],
					},
				],
			});

			if (result.canceled || result.filePaths.length === 0) {
				return { canceled: true, dataUrl: null };
			}

			const filePath = result.filePaths[0];
			const buffer = await fs.readFile(filePath);
			const mimeType = getImageMimeType(filePath) ?? "image/png";
			const base64 = buffer.toString("base64");
			const dataUrl = `data:${mimeType};base64,${base64}`;

			return { canceled: false, dataUrl };
		}),
	});
};
