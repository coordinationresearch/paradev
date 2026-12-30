import { positional, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { resolveHostClient } from "../../../lib/resolve-host-client";

export default command({
	description:
		"Record a run under the agent whose terminal this is, and print its ID",
	args: [positional("title").required().desc("What the run is building")],
	options: {
		engine: string()
			.required()
			.desc("What does the work, such as `codex` or `claude-cloud`"),
		link: string().desc("Web page that shows the run"),
		status: string()
			.enum("working", "waiting")
			.desc("What the run is doing now (default: working)"),
		workspace: string().desc(
			"ID of the workspace the run works in (default: the agent's own)",
		),
	},
	run: async ({ ctx, args, options }) => {
		const client = await resolveHostClient(ctx, {});
		const run = await client.fleetLineage.registerRun.mutate({
			title: args.title as string,
			engine: options.engine,
			link: options.link,
			status: options.status,
			workspaceId: options.workspace,
		});
		return { data: run, message: run.id };
	},
});
