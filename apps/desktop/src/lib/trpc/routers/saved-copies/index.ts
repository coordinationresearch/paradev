import { observable } from "@trpc/server/observable";
import { savedCopies } from "main/lib/saved-copies";
import {
	savedCopyId as id,
	savedCopySchema,
} from "main/lib/saved-copies/saved-copy-schema";
import { z } from "zod";
import { publicProcedure, router } from "../..";
import { createWaitingMessagesRouter } from "./waiting-messages";

/**
 * Fleet: the terminals' saved copies. A read is a mutation, so no query cache,
 * which the app saves to disk, ever holds a terminal's contents.
 */
export const createSavedCopiesRouter = () =>
	router({
		waiting: createWaitingMessagesRouter(),

		read: publicProcedure
			.input(z.object({ terminalId: id }))
			.mutation(async ({ input }) => {
				await savedCopies().whenKnown();
				return savedCopies().read(input.terminalId);
			}),

		write: publicProcedure
			.input(savedCopySchema)
			.mutation(({ input }) => savedCopies().write(input)),

		removeTerminal: publicProcedure
			.input(z.object({ terminalId: id }))
			.mutation(({ input }) => savedCopies().removeTerminal(input.terminalId)),

		removeWorkspace: publicProcedure
			.input(z.object({ hostId: id, workspaceId: id }))
			.mutation(({ input }) =>
				savedCopies().removeWorkspace(input.hostId, input.workspaceId),
			),

		/** The host answered with every workspace it still has. */
		keepOnly: publicProcedure
			.input(
				z.object({
					hostId: id,
					workspaceIds: z.array(id),
					archivedIds: z.array(id),
				}),
			)
			.mutation(({ input }) =>
				savedCopies().keepOnly(
					input.hostId,
					input.workspaceIds,
					input.archivedIds,
				),
			),

		/** The app is about to quit; answer with `savedForQuit`. */
		onQuit: publicProcedure.subscription(() =>
			observable<true>((emit) => {
				const copies = savedCopies();
				const send = () => emit.next(true);
				copies.on("quit", send);
				return () => copies.off("quit", send);
			}),
		),

		savedForQuit: publicProcedure.mutation(() => savedCopies().windowSaved()),

		/** Whether the user is signed in, on each change. */
		onSignedIn: publicProcedure.subscription(() =>
			observable<boolean>((emit) => {
				const copies = savedCopies();
				const send = (signedIn: boolean) => emit.next(signedIn);
				copies.on("signed-in", send);
				return () => copies.off("signed-in", send);
			}),
		),

		/** The switch, now and on each change. */
		onSwitch: publicProcedure.subscription(() =>
			observable<boolean>((emit) => {
				const copies = savedCopies();
				const send = (on: boolean) => emit.next(on);
				send(copies.isOn());
				copies.on("on", send);
				return () => copies.off("on", send);
			}),
		),
	});
