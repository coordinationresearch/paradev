import {
	changeAgent,
	type TerminalClient,
	type Unchanged,
} from "@superset/shared/fleet-agent-terminal";
import { isMissingProcedureError } from "@superset/shared/missing-procedure-error";

type Request = Omit<Parameters<typeof changeAgent>[0], "client" | "wait">;

/** Changes the agent on its own Mac, or from here when that Mac runs an older ParaDev. */
export async function changeSession(
	client: TerminalClient & {
		terminalAgents: {
			changeSessionSettings: {
				mutate(
					input: Omit<Request, "said"> & { said: string[] },
				): Promise<Unchanged | null>;
			};
		};
	},
	request: Request,
	changeFromHere = changeAgent,
): Promise<Unchanged | null> {
	try {
		return await client.terminalAgents.changeSessionSettings.mutate({
			...request,
			said: [...request.said],
		});
	} catch (error) {
		if (!isMissingProcedureError(error)) throw error;
		return changeFromHere({ ...request, client });
	}
}
