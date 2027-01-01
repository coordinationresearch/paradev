import { positional, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { resolveHostClient } from "../../../lib/resolve-host-client";

export default command({
	description:
		"Say what a run is doing. With only its ID, says that it is still alive",
	args: [positional("id").required().desc("Run ID")],
	options: {
		title: string().desc("New title"),
		link: string().desc("Web page that shows the run"),
		status: string()
			.enum("working", "waiting")
			.desc("What the run is doing now"),
	},
	run: async ({ ctx, args, options }) => {
		const id = args.id as string;
		const client = await resolveHostClient(ctx, {});
		const { ended } = await client.fleetLineage.updateRun.mutate({
			id,
			title: options.title,
			link: options.link,
			status: options.status,
		});
		return {
			data: { id, ended },
			message: ended ? `Run ${id} has already ended.` : `Updated run ${id}.`,
		};
	},
});
