import { fleetPages, pageOwner } from "main/lib/fleet-pages";
import {
	pageId,
	publishId,
	revisionNumber,
	workspaceName,
} from "main/lib/fleet-pages/contract";
import {
	type FleetPageOpened,
	type FleetPagesAnswer,
	MAX_PAGE_KEY_LENGTH,
	MAX_PAGE_KEYS,
	MAX_PAGE_VALUE_BYTES,
} from "shared/types/fleet-pages";
import { z } from "zod";
import { publicProcedure, router } from "..";

const pageRef = z.object({ workspaceId: workspaceName, page: pageId });
const paneId = z.uuid();
const choice = z.object({
	key: z.string().min(1).max(MAX_PAGE_KEY_LENGTH),
	json: z.string().max(MAX_PAGE_VALUE_BYTES).nullable(),
});
const unavailable = { ok: false, code: "unavailable" } as const;

/**
 * Fleet: private pages. Every one is a mutation, so no query cache, which the
 * app saves to disk, ever holds a page's title or address. A failure is an
 * answer with a code, since a thrown error would reach Sentry.
 */
export const createFleetPagesRouter = () =>
	router({
		status: publicProcedure.mutation(() => fleetPages.status()),

		list: publicProcedure
			.input(z.object({ workspaceId: workspaceName }))
			.mutation(({ input }) => fleetPages.list(input.workspaceId)),

		read: publicProcedure
			.input(
				pageRef.extend({
					viewId: z.uuid().optional(),
					awaits: publishId.optional(),
				}),
			)
			.mutation(({ input }) => fleetPages.read(input)),

		open: publicProcedure
			.input(
				pageRef.extend({
					paneId,
					revision: revisionNumber.optional(),
					publish: publishId.optional(),
					placeOf: z.union([revisionNumber, publishId]).optional(),
				}),
			)
			.mutation(
				async ({ ctx, input }): Promise<FleetPagesAnswer<FleetPageOpened>> => {
					const contents = ctx.senderWindow?.webContents;
					if (!contents) return { ok: false, code: "bad-request" };
					return fleetPages.open(pageOwner(contents), input);
				},
			),

		history: publicProcedure
			.input(pageRef)
			.mutation(({ input }) => fleetPages.history(input)),

		pictures: publicProcedure
			.input(pageRef)
			.mutation(({ input }) => fleetPages.pictures(input)),

		sync: publicProcedure.mutation(() => fleetPages.sync()),

		loaded: publicProcedure
			.input(z.object({ viewId: z.uuid() }))
			.mutation(async ({ ctx, input }) => {
				const id = ctx.senderWindow?.webContents.id;
				return id !== undefined && (await fleetPages.loaded(id, input.viewId));
			}),

		choices: publicProcedure
			.input(z.object({ viewId: z.uuid() }))
			.mutation(async ({ ctx, input }) => {
				const id = ctx.senderWindow?.webContents.id;
				if (id === undefined) return unavailable;
				return fleetPages.choices(id, input.viewId);
			}),

		saveChoice: publicProcedure
			.input(choice.extend({ viewId: z.uuid(), change: z.uuid() }))
			.mutation(async ({ ctx, input }) => {
				const id = ctx.senderWindow?.webContents.id;
				if (id === undefined) return unavailable;
				return fleetPages.saveChoice(id, input);
			}),

		sendChoices: publicProcedure
			.input(
				z.object({
					viewId: z.uuid(),
					send: z.uuid(),
					// Every value new, and as many removed.
					changes: z
						.array(choice)
						.min(1)
						.max(MAX_PAGE_KEYS * 2),
				}),
			)
			.mutation(async ({ ctx, input }) => {
				const id = ctx.senderWindow?.webContents.id;
				if (id === undefined) return unavailable;
				return fleetPages.sendChoices(id, input);
			}),

		drop: publicProcedure
			.input(z.object({ viewId: z.uuid() }))
			.mutation(({ ctx, input }) => {
				const id = ctx.senderWindow?.webContents.id;
				if (id !== undefined) fleetPages.drop(id, input.viewId);
			}),

		shown: publicProcedure
			.input(z.object({ ms: z.number().nonnegative(), isAhead: z.boolean() }))
			.mutation(({ input }) => fleetPages.shown(input)),

		release: publicProcedure
			.input(z.object({ paneId }))
			.mutation(({ ctx, input }) => {
				const id = ctx.senderWindow?.webContents.id;
				if (id !== undefined) fleetPages.release(id, input.paneId);
			}),
	});
