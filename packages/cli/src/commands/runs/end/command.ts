import { boolean, positional } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { resolveHostClient } from "../../../lib/resolve-host-client";

export default command({
	description: "Record that a run ended",
	args: [positional("id").required().desc("Run ID")],
	options: {
		failed: boolean().desc("The run failed"),
	},
	run: async ({ ctx, args, options }) => {
		const id = args.id as string;
		const client = await resolveHostClient(ctx, {});
		await client.fleetLineage.endRun.mutate({
			id,
			status: options.failed ? "failed" : "done",
		});
		return { data: { id, ended: true }, message: `Ended run ${id}.` };
	},
});
