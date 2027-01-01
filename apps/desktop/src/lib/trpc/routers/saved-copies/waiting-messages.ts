import { observable } from "@trpc/server/observable";
import { waitingMessages } from "main/lib/waiting-messages";
import {
	readUpToSchema,
	sendOutcomeSchema,
	waitingTargetSchema,
	waitingTextSchema,
} from "main/lib/waiting-messages/waiting-messages-schema";
import type { WaitingMessagesNow } from "shared/types/waiting-messages";
import { z } from "zod";
import { publicProcedure, router } from "../..";

const terminalId = z.string().min(1).max(200);

/** Fleet: the messages that wait for a Mac, one set for every window. */
export const createWaitingMessagesRouter = () =>
	router({
		/** All of them, now and after each change. */
		onChange: publicProcedure.subscription(() =>
			observable<WaitingMessagesNow>((emit) => {
				const messages = waitingMessages();
				const send = (now: WaitingMessagesNow) => emit.next(now);
				send(messages.now());
				messages.on("change", send);
				return () => messages.off("change", send);
			}),
		),
		write: publicProcedure
			.input(z.object({ target: waitingTargetSchema, text: waitingTextSchema }))
			.mutation(({ input }) =>
				waitingMessages().write(input.target, input.text),
			),
		submit: publicProcedure
			.input(
				z.object({
					target: waitingTargetSchema,
					text: waitingTextSchema,
					read: readUpToSchema,
					rev: z.number().optional(),
				}),
			)
			.mutation(({ input }) =>
				waitingMessages().submit(
					input.target,
					input.text,
					input.read,
					input.rev,
				),
			),
		queue: publicProcedure
			.input(
				z.object({
					target: waitingTargetSchema,
					text: waitingTextSchema,
					read: readUpToSchema,
				}),
			)
			.mutation(({ input }) =>
				waitingMessages().queue(input.target, input.text, input.read),
			),
		takeTurn: publicProcedure
			.input(z.object({ terminalId }))
			.mutation(({ input }) => waitingMessages().takeTurn(input.terminalId)),
		endTurn: publicProcedure
			.input(z.object({ terminalId, turn: z.number() }))
			.mutation(({ input }) =>
				waitingMessages().endTurn(input.terminalId, input.turn),
			),
		discard: publicProcedure
			.input(z.object({ terminalId, rev: z.number().optional() }))
			.mutation(({ input }) =>
				waitingMessages().discard(input.terminalId, input.rev),
			),
		markNoticed: publicProcedure
			.input(z.object({ terminalId, rev: z.number() }))
			.mutation(({ input }) =>
				waitingMessages().markNoticed(input.terminalId, input.rev),
			),
		claim: publicProcedure
			.input(z.object({ terminalId }))
			.mutation(({ input }) => waitingMessages().claim(input.terminalId)),
		settle: publicProcedure
			.input(
				z.object({ terminalId, rev: z.number(), outcome: sendOutcomeSchema }),
			)
			.mutation(({ input }) =>
				waitingMessages().settle(input.terminalId, input.rev, input.outcome),
			),
	});
