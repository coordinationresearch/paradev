import { fleetPages, pageOwner } from "main/lib/fleet-pages";
import {
	pageId,
	publishId,
	revisionNumber,
	workspaceName,
} from "main/lib/fleet-pages/contract";
import type {
	FleetPageOpened,
	FleetPagesAnswer,
} from "shared/types/fleet-pages";
import { z } from "zod";
import { publicProcedure, router } from "..";

const pageRef = z.object({ workspaceId: workspaceName, page: pageId });
const paneId = z.uuid();

/**
 * Fleet: private pages. Every one is a mutation, so no query cache, which the
 * app saves to disk, ever holds a page's title or address. A failure is an
 * answer with a code, since a thrown error would reach Sentry.
 */
export const createFleetPagesRouter = () =>
	router({
		list: publicProcedure
			.input(z.object({ workspaceId: workspaceName }))
			.mutation(({ input }) => fleetPages.list(input.workspaceId)),

		read: publicProcedure
			.input(pageRef.extend({ viewId: z.uuid().optional() }))
			.mutation(({ input }) => fleetPages.read(input)),

		open: publicProcedure
			.input(
				pageRef.extend({
					paneId,
					revision: revisionNumber.optional(),
					publish: publishId.optional(),
					placeOf: revisionNumber.optional(),
				}),
			)
			.mutation(
				async ({ ctx, input }): Promise<FleetPagesAnswer<FleetPageOpened>> => {
					const contents = ctx.senderWindow?.webContents;
					if (!contents) return { ok: false, code: "bad-request" };
					return fleetPages.open(pageOwner(contents), input);
				},
			),

		sync: publicProcedure.mutation(() => fleetPages.sync()),

		loaded: publicProcedure
			.input(z.object({ viewId: z.uuid() }))
			.mutation(async ({ ctx, input }) => {
				const id = ctx.senderWindow?.webContents.id;
				return id !== undefined && (await fleetPages.loaded(id, input.viewId));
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
