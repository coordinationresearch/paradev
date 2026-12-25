import { getHostId } from "@superset/shared/host-info";
import { z } from "zod";
import { requireLineage, requireStartedBy } from "../../../fleet-agent-lineage";
import { protectedProcedure, queryProcedure, router } from "../../index";

const runId = z.string().trim().min(1).max(128);
const title = z.string().trim().min(1).max(200);
const link = z
	.string()
	.max(2_000)
	.regex(/^https?:\/\//i, "A link must start with http:// or https://");
const openStatus = z.enum(["working", "waiting"]);

export const fleetLineageRouter = router({
	snapshot: queryProcedure.query(({ ctx }) => ({
		hostId: getHostId(),
		...requireLineage(ctx).snapshot(),
	})),
	registerRun: protectedProcedure
		.input(
			z.object({
				title,
				engine: z.string().trim().min(1).max(64),
				link: link.optional(),
				status: openStatus.optional(),
				workspaceId: z.string().uuid().optional(),
			}),
		)
		.mutation(({ ctx, input }) =>
			requireLineage(ctx).registerRun(requireStartedBy(), input),
		),
	updateRun: protectedProcedure
		.input(
			z.object({
				id: runId,
				title: title.optional(),
				link: link.optional(),
				status: openStatus.optional(),
			}),
		)
		.mutation(({ ctx, input }) => requireLineage(ctx).updateRun(input)),
	endRun: protectedProcedure
		.input(
			z.object({
				id: runId,
				status: z.enum(["done", "failed"]).default("done"),
			}),
		)
		.mutation(({ ctx, input }) =>
			requireLineage(ctx).endRun(input.id, input.status),
		),
});
